window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const Audio = NS.Audio;
  const Sprites = NS.Sprites.buildAll();
  const Actors = NS.Actors;
  const Scenes = NS.Scenes;
  const SnowPhysics = NS.SnowPhysics;
  const Harvest = NS.Harvest;
  const Ecology = NS.Ecology;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let zoom = 1.0;
  let effectiveZoom = 1.0;
  let minZoomAllowed = 0.68;
  let curScene = null;

  function updateZoomLimit() {
    const sw = curScene ? curScene.def.width : 3400;
    const sh = curScene ? curScene.def.height : 2800;
    const baseMinZ = (curScene && curScene.def.id === 'summit') ? 0.56 : 0.68;
    minZoomAllowed = Math.max(baseMinZ, viewW / (sw - 24), viewH / (sh - 24));
    const zSlider = document.getElementById('zoomSlider');
    const zVal = document.getElementById('zoomVal');
    if (zSlider) {
      zSlider.min = minZoomAllowed.toFixed(2);
      if (zoom < minZoomAllowed) {
        zoom = minZoomAllowed;
        zSlider.value = zoom.toFixed(2);
        if (zVal) zVal.textContent = zoom.toFixed(2) + '×';
      }
    }
  }

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    updateZoomLimit();
  }
  window.addEventListener('resize', resize);

  // ============================================================
  // 1. 按需加载与离幕显存释放底座（内存中永远只保留当前一幕的离屏大画布，显存直降 67%！）
  // ============================================================
  const sceneDefs = {
    valley: Scenes.buildValleyScene(),
    lake:   Scenes.buildLakeScene(),
    canyon: Scenes.buildCanyonScene(),
    summit: Scenes.buildSummitScene()
  };

  // 每幕轻量持久化元数据（仅保存几 KB 的速写图探索位图，切幕销毁大画布后进度依然完整留存！）
  function createSceneMeta(def) {
    const sketchCols = Math.max(52, Math.round(def.width / 62));
    const sketchRows = Math.max(36, Math.round(def.height / 62));
    const visited = new Uint8Array(sketchCols * sketchRows);
    let visitedCount = 0;
    let totalWalkCells = 0;
    for (let r = 0; r < sketchRows; r++) {
      const wy = ((r + 0.5) / sketchRows) * def.height;
      for (let c = 0; c < sketchCols; c++) {
        const wx = ((c + 0.5) / sketchCols) * def.width;
        if (def.isWalkableGround(wx, wy)) totalWalkCells++;
      }
    }

    return {
      id: def.id,
      def,
      sketchCols,
      sketchRows,
      visited,
      markVisited(wx, wy, rad) {
        const c0 = Math.max(0, Math.floor(((wx - rad) / def.width) * sketchCols));
        const c1 = Math.min(sketchCols - 1, Math.ceil(((wx + rad) / def.width) * sketchCols));
        const r0 = Math.max(0, Math.floor(((wy - rad) / def.height) * sketchRows));
        const r1 = Math.min(sketchRows - 1, Math.ceil(((wy + rad) / def.height) * sketchRows));
        for (let r = r0; r <= r1; r++) {
          const cy = ((r + 0.5) / sketchRows) * def.height;
          for (let c = c0; c <= c1; c++) {
            const idx = r * sketchCols + c;
            if (visited[idx]) continue;
            const cx = ((c + 0.5) / sketchCols) * def.width;
            if (Math.hypot(cx - wx, cy - wy) <= rad && def.isWalkableGround(cx, cy)) {
              visited[idx] = 1;
              visitedCount++;
            }
          }
        }
      },
      restoreVisited(hex) {
        visited.fill(0);
        visitedCount = 0;
        if (NS.Save && hex) {
          NS.Save.unpackBits(hex, visited);
          for (let i = 0; i < visited.length; i++) if (visited[i]) visitedCount++;
        }
      },
      resetVisited() {
        visited.fill(0);
        visitedCount = 0;
      },
      getExplorePct: () => totalWalkCells > 0 ? Math.min(100, Math.round((visitedCount / totalWalkCells) * 100)) : 0
    };
  }

  const sceneMetaBank = {
    valley: createSceneMeta(sceneDefs.valley),
    lake:   createSceneMeta(sceneDefs.lake),
    canyon: createSceneMeta(sceneDefs.canyon),
    summit: createSceneMeta(sceneDefs.summit)
  };

  function disposeSceneInstance(sc) {
    if (!sc) return;
    if (sc.backdropCanvas) { sc.backdropCanvas.width = 0; sc.backdropCanvas.height = 0; }
    if (sc.terrainCanvas) { sc.terrainCanvas.width = 0; sc.terrainCanvas.height = 0; }
    if (sc.trackCanvas) { sc.trackCanvas.width = 0; sc.trackCanvas.height = 0; }
    if (sc.snowField && typeof sc.snowField.dispose === 'function') sc.snowField.dispose();
  }

  function buildSceneInstance(def, meta) {
    const layout = def.buildLayout();
    const backdropCanvas = def.createBackdropCanvas();
    const terrainCanvas = def.createTerrainCanvas(layout.floorPatches);

    const trackScale = (window.innerWidth <= 900 || (navigator.deviceMemory && navigator.deviceMemory <= 4)) ? 0.5 : 1.0;
    const trackCanvas = document.createElement('canvas');
    trackCanvas.width = Math.ceil(def.width * trackScale);
    trackCanvas.height = Math.ceil(def.height * trackScale);
    const trCtx = trackCanvas.getContext('2d');
    if (trackScale !== 1.0) trCtx.setTransform(trackScale, 0, 0, trackScale, 0, 0);

    const groundClip = new Path2D();
    for (let x = 0; x <= def.width; x += 18) {
      const y = def.northWallY(x) + 2;
      if (x === 0) groundClip.moveTo(x, y); else groundClip.lineTo(x, y);
    }
    for (let x = def.width; x >= 0; x -= 18) {
      groundClip.lineTo(x, def.southCliffY(x) - 2);
    }
    groundClip.closePath();

    const staticProps = [];
    const circleColliders = [];
    const boxColliders = [];
    const droppedItems = [];

    function addProp(kind, sprite, x, y, opts = {}) {
      const isTree = (kind === 'birch' || opts.isTree);
      const hasSnowLayers = !!(sprite && (sprite.snowMid || sprite.snowHeavy || (sprite.canopy && sprite.canopy.snowHeavy)));
      const p = {
        kind,
        sprite,
        x, y,
        scale: opts.scale || 1.0,
        flip: opts.flip || 1,
        isTree,
        isAlpine: !!opts.isAlpine,
        isLowPlant: !!opts.isLowPlant,
        isPillar: !!opts.isPillar,
        hasSnowLayers,
        buryable: !!opts.buryable,
        buryRadius: opts.buryRadius || 28,
        swayAmp: opts.swayAmp || 0,
        swayPhase: opts.swayPhase || Math.random() * 6.28,
        contactRx: opts.contactRx || 28,
        contactRy: opts.contactRy || 11,
        castOblique: opts.castOblique !== false,
        foregroundFade: !!opts.foregroundFade,
        canopyAlpha: 1.0,
        bodyAlpha: 1.0,
        snowLoad: (isTree || hasSnowLayers) ? (0.38 + Math.random() * 0.34) : 0,
        bounceVel: 0,
        bounceOff: 0,
        rustleVel: 0,
        rustleOff: 0,
        rustleCooldown: 0,
        shakeCooldown: 0
      };
      staticProps.push(p);
      if (opts.collideR) circleColliders.push({ x, y, r: opts.collideR });
      return p;
    }

    let cabinProp = null;
    let dugoutProp = null;
    let heroBirchProp = null;

    // 规则约束对称门桩（全部由 scenes.js 按路径法向统一派生，绝不压踏板或错位！）
    if (def.gatePosts) {
      def.gatePosts.forEach(gp => {
        addProp('prop', Sprites.post, gp.x, gp.y, { scale: 0.96, flip: gp.flip || 1, contactRx: 14, contactRy: 6, collideR: 8 });
      });
    }

    if (def.id === 'valley') {
      // 上阶：爷爷暖炉木屋
      const cp = def.cabinPos;
      cabinProp = addProp('cabin', Sprites.cabin, cp.x, cp.y, { scale: 1.06, contactRx: 118, contactRy: 28 });
      boxColliders.push({ minX: cp.x - 114, maxX: cp.x + 106, minY: cp.y - 82, maxY: cp.y + 8 });
      addProp('prop', Sprites.bush, cp.x - 138, cp.y - 8, { scale: 0.92, swayAmp: 0.02, contactRx: 24, contactRy: 9, collideR: 15, buryable: true, isLowPlant: true, buryRadius: 28 });
      addProp('prop', Sprites.stump, cp.x + 146, cp.y + 42, { scale: 0.92, contactRx: 22, contactRy: 9, collideR: 15, buryable: true, buryRadius: 24 });

      // 上阶：高茸老白桦
      const hb = def.heroBirchPos;
      heroBirchProp = addProp('birch', Sprites.heroBirch, hb.x, hb.y, { scale: 1.06, swayAmp: 0.018, contactRx: 34, contactRy: 12, collideR: 16, isTree: true });

      // 中阶：中央玄武岩观景崖敖包
      if (def.overlookPos) {
        addProp('prop', Sprites.overlookCairn, def.overlookPos.x, def.overlookPos.y, { scale: 1.02, contactRx: 28, contactRy: 10, collideR: 16 });
      }

      // 下阶：红松深谷地窨子（避风暖点）
      if (def.dugoutPos) {
        const dp = def.dugoutPos;
        dugoutProp = addProp('prop', Sprites.dugoutShelter, dp.x, dp.y, { scale: 1.10, contactRx: 90, contactRy: 24, buryable: true, buryRadius: 72 });
        boxColliders.push({ minX: dp.x - 76, maxX: dp.x + 76, minY: dp.y - 46, maxY: dp.y + 8 });
        addProp('prop', Sprites.stump, dp.x + 114, dp.y + 26, { scale: 0.88, contactRx: 20, contactRy: 8, collideR: 13, buryable: true, buryRadius: 22 });
      }

      // 下阶多处老枯松蜜树洞
      const honeyList = def.honeyTreePositions || (def.honeyTreePos ? [def.honeyTreePos] : []);
      honeyList.forEach(hp => {
        addProp('prop', Sprites.honeyTree, hp.x, hp.y, { scale: 1.08, contactRx: 44, contactRy: 16, collideR: 26, buryable: true, buryRadius: 36 });
      });

      // 下阶西南：巨型风倒红松老参窝
      const gp = def.giantPinePos;
      addProp('prop', Sprites.giantFallenPine, gp.x, gp.y, { scale: 1.08, contactRx: 92, contactRy: 22, buryable: true, buryRadius: 72 });
      boxColliders.push({ minX: gp.x - 90, maxX: gp.x + 86, minY: gp.y - 34, maxY: gp.y + 6 });
      addProp('prop', Sprites.saltRock, gp.x + 158, gp.y + 112, { scale: 1.02, contactRx: 46, contactRy: 16, collideR: 30, buryable: true, buryRadius: 42 });

      // 下阶多处深雪倒木老参窝地标
      (def.extraFallenLogs || []).forEach(fl => {
        addProp('prop', Sprites.fallenLog, fl.x, fl.y, { scale: 1.05, flip: fl.flip || -1, contactRx: 56, contactRy: 16, collideR: 22, buryable: true, buryRadius: 50 });
        addProp('prop', Sprites.bush, fl.x + 76, fl.y + 62, { scale: 0.94, swayAmp: 0.022, contactRx: 24, contactRy: 9, collideR: 14, buryable: true, isLowPlant: true, buryRadius: 26 });
      });

      // 最南端云海绝壁敖包
      addProp('prop', Sprites.overlookCairn, 2600, def.southCliffY(2600) - 48, { scale: 1.0, contactRx: 26, contactRy: 10, collideR: 16 });
    } else if (def.id === 'lake') {
      if (def.frozenBoatPos) {
        const bp = def.frozenBoatPos;
        addProp('prop', Sprites.frozenBoat, bp.x, bp.y, { scale: 1.08, contactRx: 66, contactRy: 18 });
        boxColliders.push({ minX: bp.x - 54, maxX: bp.x + 54, minY: bp.y - 24, maxY: bp.y + 6 });
      }
      // 冰瀑跌水潭两侧观景玄武岩（潭水阻挡已由 scenes.js 真椭圆 resolveMidCliffCollision 精确接管）
      if (def.plungePool) {
        const pp = def.plungePool;
        addProp('prop', Sprites.basaltScrees[0], pp.x - 246, pp.y + 18, { scale: 1.02, contactRx: 46, contactRy: 14, collideR: 22, buryable: true, buryRadius: 44 });
        addProp('prop', Sprites.basaltScrees[1], pp.x + 226, pp.y + 18, { scale: 1.0, contactRx: 46, contactRy: 14, collideR: 22, buryable: true, buryRadius: 44 });
      }
      // 聚龙四级五彩阶梯温泉岸石（池心阻挡由真椭圆 resolveMidCliffCollision 精确接管）
      if (def.hotSpringTerraces) {
        addProp('prop', Sprites.basaltScrees[0], 935, 845, { scale: 0.96, contactRx: 44, contactRy: 14, collideR: 22, buryable: true, buryRadius: 42 });
        addProp('prop', Sprites.basaltScrees[1], 1625, 1140, { scale: 0.92, contactRx: 42, contactRy: 14, collideR: 22, buryable: true, buryRadius: 40 });
      }
      addProp('prop', Sprites.overlookCairn, 2140, def.southCliffY(2140) - 46, { scale: 1.0, contactRx: 26, contactRy: 10, collideR: 16 });
      addProp('prop', Sprites.fallenLog, 3330, 2145, { scale: 1.02, flip: 1, contactRx: 52, contactRy: 15, collideR: 20, buryable: true, buryRadius: 46 });
      addProp('prop', Sprites.fallenLog, 2720, 865,  { scale: 1.0, flip: -1, contactRx: 52, contactRy: 15, collideR: 20, buryable: true, buryRadius: 46 });
    } else if (def.id === 'canyon') {
      // 第三幕：岳桦林与锦江熔岩大峡谷专属地标
      if (def.alcovePos) {
        const ap = def.alcovePos;
        addProp('prop', Sprites.overlookCairn, ap.x, ap.y, { scale: 1.04, contactRx: 28, contactRy: 10, collideR: 16 });
        addProp('prop', Sprites.pumicePillars[0], ap.x + 108, ap.y - 26, { scale: 1.12, contactRx: 44, contactRy: 16, collideR: 28, isPillar: true, foregroundFade: true });
        addProp('prop', Sprites.basaltScrees[0], ap.x - 196, ap.y + 38, { scale: 0.96, contactRx: 46, contactRy: 14, collideR: 22, buryable: true, buryRadius: 44 });
      }
      // 悬空裂谷桥畔观峡敖包 + 南崖望谷敖包
      addProp('prop', Sprites.overlookCairn, 1955, def.midCliffY(1955) - 46, { scale: 0.96, contactRx: 26, contactRy: 10, collideR: 15 });
      addProp('prop', Sprites.overlookCairn, 2100, def.southCliffY(2100) - 48, { scale: 1.0, contactRx: 26, contactRy: 10, collideR: 16 });
      addProp('prop', Sprites.fallenLog, 875, 1815, { scale: 0.98, flip: -1, contactRx: 50, contactRy: 15, collideR: 20, buryable: true, buryRadius: 44 });
    } else {
      // 第四幕天池环崖：纯高岭黑岩 + 观景栈台敖包与经幡引路桩（彻底移除违和歪树！）
      const cr = def.cairnPos;
      addProp('prop', Sprites.overlookCairn, cr.x, cr.y, { scale: 1.08, contactRx: 28, contactRy: 10, collideR: 16 });
      if (def.outletCairnPos) {
        addProp('prop', Sprites.overlookCairn, def.outletCairnPos.x, def.outletCairnPos.y, { scale: 1.0, flip: -1, contactRx: 26, contactRy: 10, collideR: 16 });
      }
      // 观景栈台两侧经幡立桩 + 西南登顶引路红布桩
      [[1742, 1142, 1], [2078, 1142, -1], [1160, 1415, 1], [1565, 1285, -1]].forEach(([px, py, fl]) => {
        addProp('prop', Sprites.post, px, py, { scale: 0.96, flip: fl, contactRx: 13, contactRy: 5, collideR: 7 });
      });
      addProp('prop', Sprites.basaltScrees[0], 1085, 1295, { scale: 0.96, contactRx: 44, contactRy: 14, collideR: 22, buryable: true, buryRadius: 42 });
      addProp('prop', Sprites.basaltScrees[1], 2235, 1165, { scale: 0.92, contactRx: 44, contactRy: 14, collideR: 22, buryable: true, buryRadius: 42 });
    }

    layout.trees.forEach(tr => {
      if (tr.kind === 'pumicePillar') {
        addProp('prop', Sprites.pumicePillars[tr.variant % Sprites.pumicePillars.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0,
          contactRx: 42 * tr.scale, contactRy: 15 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isPillar: true, foregroundFade: tr.foregroundFade
        });
      } else if (tr.kind === 'beautyPine') {
        addProp('prop', Sprites.beautyPine, tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.015,
          contactRx: 44 * tr.scale, contactRy: 14 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, foregroundFade: tr.foregroundFade
        });
      } else if (tr.kind === 'rimeTree') {
        addProp('prop', Sprites.rimeTrees[tr.variant % Sprites.rimeTrees.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.018,
          contactRx: 38 * tr.scale, contactRy: 13 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, foregroundFade: tr.foregroundFade
        });
      } else if (tr.kind === 'alpineBirch') {
        addProp('prop', Sprites.alpineBirches[tr.variant % Sprites.alpineBirches.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.020,
          contactRx: 36 * tr.scale, contactRy: 12 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, isAlpine: true, foregroundFade: true
        });
      } else if (tr.kind === 'basaltScree') {
        addProp('prop', Sprites.basaltScrees[tr.variant % Sprites.basaltScrees.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip,
          contactRx: 46 * tr.scale, contactRy: 14 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          buryable: true, buryRadius: 46 * tr.scale
        });
      } else if (tr.kind === 'birch') {
        addProp('birch', Sprites.birches[tr.variant % Sprites.birches.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.020,
          contactRx: 30 * tr.scale, contactRy: 11 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true
        });
      } else if (tr.kind === 'tallPine') {
        addProp('prop', Sprites.tallOldPine, tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.014,
          contactRx: 48 * tr.scale, contactRy: 16 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, foregroundFade: tr.foregroundFade
        });
      } else if (tr.kind === 'seedling') {
        addProp('prop', Sprites.pineSeedling, tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.022,
          contactRx: 26 * tr.scale, contactRy: 10 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, buryable: true, isLowPlant: true, buryRadius: 28 * tr.scale
        });
      } else {
        addProp('prop', Sprites.pines[tr.variant % Sprites.pines.length], tr.x, tr.y, {
          scale: tr.scale, flip: tr.flip, swayAmp: 0.016,
          contactRx: 44 * tr.scale, contactRy: 14 * tr.scale,
          castOblique: tr.castOblique, collideR: tr.collideR,
          isTree: true, foregroundFade: tr.foregroundFade
        });
      }
    });

    layout.groundProps.forEach(gp => {
      if (gp.kind === 'alpineRhodo') {
        addProp('prop', Sprites.alpineRhodo, gp.x, gp.y, {
          scale: gp.scale, flip: gp.flip, swayAmp: 0.020,
          contactRx: 26 * gp.scale, contactRy: 10 * gp.scale, collideR: 13,
          buryable: true, isLowPlant: true, buryRadius: 28 * gp.scale
        });
      } else if (gp.kind === 'bush') {
        addProp('prop', Sprites.bush, gp.x, gp.y, {
          scale: gp.scale, flip: gp.flip, swayAmp: 0.024,
          contactRx: 24 * gp.scale, contactRy: 9 * gp.scale, collideR: 13,
          buryable: true, isLowPlant: true, buryRadius: 26 * gp.scale
        });
      } else {
        addProp('prop', Sprites.stoneGrassCluster, gp.x, gp.y, {
          scale: gp.scale, flip: gp.flip,
          contactRx: 38 * gp.scale, contactRy: 13 * gp.scale, collideR: 20,
          buryable: true, isLowPlant: true, buryRadius: 38 * gp.scale
        });
      }
    });

    const snowField = SnowPhysics.createSnowField(def, staticProps);
    const ecology = Ecology ? Ecology.createSceneEcology(def) : null;

    function resetTracks() {
      trCtx.save();
      trCtx.setTransform(1, 0, 0, 1, 0, 0);
      trCtx.clearRect(0, 0, trackCanvas.width, trackCanvas.height);
      trCtx.restore();
      droppedItems.length = 0;
    }

    return {
      def,
      meta,
      backdropCanvas,
      terrainCanvas,
      trackCanvas,
      trackScale,
      trCtx,
      groundClip,
      staticProps,
      circleColliders,
      boxColliders,
      droppedItems,
      driftItems: [],
      driftSpawnTimer: 1.4,
      ecology,
      cabinProp,
      dugoutProp,
      heroBirchProp,
      snowField,
      sketchCols: meta.sketchCols,
      sketchRows: meta.sketchRows,
      visited: meta.visited,
      getExplorePct: () => meta.getExplorePct(),
      markVisited: (wx, wy, rad) => meta.markVisited(wx, wy, rad),
      restoreVisited: (hex) => meta.restoreVisited(hex),
      resetVisited: () => meta.resetVisited(),
      resetTracks
    };
  }

  function mountScene(id) {
    const safeId = sceneDefs[id] ? id : 'valley';
    if (curScene && curScene.def.id === safeId) return curScene;
    if (curScene) disposeSceneInstance(curScene);
    curScene = buildSceneInstance(sceneDefs[safeId], sceneMetaBank[safeId]);
    if (safeId === 'valley' && NS.Gameplay) {
      syncBirchVisual(NS.Gameplay.state.birchState);
    }
    if (curScene.def.waterfallOutflowPts && curScene.driftItems.length === 0) {
      spawnCreekDriftItem(curScene, 0.12);
      curScene.driftSpawnTimer = 6.2;
    }
    updateZoomLimit();
    return curScene;
  }

  // 开机仅挂载第一幕红松木屋谷（其余两幕离屏画布零分配，待登山进入时再按需构建！）
  mountScene('valley');
  resize();

  // ============================================================
  // 2. 实体、雪沟落笔、树冠砸雪团与跨幕/同幕滑道状态
  // ============================================================
  let sledHeavy = false;

  const player = {
    x: curScene.def.defaultSpawn.x,
    y: curScene.def.defaultSpawn.y,
    vx: 0, vy: 0,
    facing: 1, heading: 0.4,
    walkPhase: 0, stepAccum: 0, leftFoot: true,
    breathTimer: 0,
    slopeClimb: 0,
    snowDepthHere: 0.45,
    warmth: 1.0,
    shelterName: '',
    shelterRatio: 0,
    leeShelter: 0,
    headwind: 0,
    stamina: 1.0,
    exhausted: false,
    sprintBlend: 0,
    staminaRegenDelay: 0,
    staminaShowAlpha: 0,
    staminaFullHold: 0
  };
  const sled = {
    x: player.x - 68, y: player.y + 18,
    prevX: player.x - 68, prevY: player.y + 18,
    facing: 1
  };
  const playerRig = Actors.createPlayerRig(player);

  let activePet = null;
  NS.PetSlot = {
    mountPet: (petDef) => { activePet = petDef || null; },
    unmountPet: () => { activePet = null; },
    getActivePet: () => activePet
  };

  const sledTrailBreadcrumbs = [];
  function resetSledBehindPlayer(dx, dy) {
    let sx = player.x + dx;
    let sy = player.y + dy;
    if (curScene) {
      [sx, sy] = clampToMountainGround(sx, sy);
      [sx, sy] = resolveBoxCollisions(sx, sy, 13);
      [sx, sy] = resolveCircleCollisions(sx, sy, 12, 0, 0, 0);
    }
    sled.x = sx;
    sled.y = sy;
    sled.prevX = sled.x; sled.prevY = sled.y;
    sledTrailBreadcrumbs.length = 0;
    sledTrailBreadcrumbs.push({ x: sled.x, y: sled.y });
    sledTrailBreadcrumbs.push({ x: player.x, y: player.y });
  }
  resetSledBehindPlayer(-68, 18);

  const transition = {
    alpha: 0,
    phase: 'idle',
    targetId: null,
    spawnPos: null,
    afterLandingRide: false,
    crossingText: ''
  };

  function switchScene(targetId, spawnPos, afterLandingRide = false, crossingText = '') {
    if (transition.phase !== 'idle') return;
    if (freeSled.active) stopFreeSled(false);
    transition.phase = 'out';
    transition.targetId = targetId;
    transition.spawnPos = spawnPos;
    transition.afterLandingRide = afterLandingRide;
    transition.crossingText = crossingText || (sceneDefs[targetId] ? sceneDefs[targetId].name : '');
  }

  function applySceneSwap() {
    if (!sceneDefs[transition.targetId]) return;
    // 清空上一幕残留瞬态粒子（雪团、热泉白雾、刨雪粒等）
    fallingClumps.length = 0;
    steamPuffs.length = 0;
    snowDigPuffs.length = 0;
    branchSnowPuffs.length = 0;
    warmthMotes.length = 0;
    breathPuffs.length = 0;
    sonarRings.length = 0;

    // 销毁上一幕大画布释放显存，按需构建新幕实景！
    mountScene(transition.targetId);

    const sp = transition.spawnPos || curScene.def.defaultSpawn;
    player.x = sp.x; player.y = sp.y;
    player.vx = 0; player.vy = 0;
    resetSledBehindPlayer(-62, 16);
    curScene.markVisited(player.x, player.y, 205);
    if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);
    cam.x = player.x; cam.y = player.y - 24;
    const cl = clampCamera(cam.x, cam.y);
    cam.x = cl.x; cam.y = cl.y;

    document.querySelectorAll('.act-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.act === curScene.def.id);
    });

    if (activePet && typeof activePet.teleportNear === 'function') {
      activePet.teleportNear(player.x, player.y);
    }

    if (transition.afterLandingRide && curScene.def.landingChute) {
      startSledRide(curScene.def.landingChute, false);
    } else if (NS.Gameplay) {
      NS.Gameplay.showToast(`${curScene.def.name} · ${curScene.def.getDisplayAltitudeMeters(player.x, player.y)}m`);
    }
    requestAutoSave();
  }

  const sledRide = {
    active: false,
    chute: null,
    crossToValley: false,
    dist: 0,
    speed: 0,
    tx: 0, ty: 1,
    sprayTimer: 0,
    cooldown: 0
  };

  function startSledRide(chute, crossToValley = false) {
    if (!chute || sledRide.active) return;
    sledRide.active = true;
    sledRide.chute = chute;
    sledRide.crossToValley = crossToValley;
    sledRide.dist = 0;
    const sledBoost = getUpgrades().ironSled ? 1.35 : 1.0;
    sledRide.speed = (crossToValley ? 260 : 340) * sledBoost;
    sledRide.sprayTimer = 0;
    const s0 = Scenes.sampleChuteAtDist(chute, 0);
    player.x = s0.x; player.y = s0.y;
    sled.x = s0.x; sled.y = s0.y; sled.prevX = s0.x; sled.prevY = s0.y;
    sledRide.tx = s0.tx; sledRide.ty = s0.ty;
    Audio.playFootstep('heavySnow');
  }

  function finishSledRide() {
    if (!sledRide.active) return;
    const tx = sledRide.tx, ty = sledRide.ty;
    const shouldCross = sledRide.crossToValley;
    const chuteId = sledRide.chute ? sledRide.chute.id : '';
    sledRide.active = false;
    sledRide.chute = null;
    sledRide.crossToValley = false;
    sledRide.cooldown = 0.65;
    Audio.setSledGlideAudio(false, 0);

    if (shouldCross) {
      if (chuteId === 'canyonToLake') {
        switchScene('lake', sceneDefs.lake.fromCanyonSpawn, false, '穿熔岩雪槽 · 速降长白冰瀑温泉谷');
      } else {
        switchScene('valley', sceneDefs.valley.landingChute.start, true, '穿雪雾速降 · 冲回山脚爷爷木屋');
      }
      return;
    }

    Audio.playFootstep('heavySnow');
    for (let k = 0; k < 14; k++) {
      snowDigPuffs.push({
        x: player.x + (Math.random() - 0.5) * 30, y: player.y + (Math.random() - 0.5) * 16,
        vx: tx * (35 + Math.random() * 65) + (Math.random() - 0.5) * 70,
        vy: -28 - Math.random() * 38, age: 0.05
      });
    }
    resetSledBehindPlayer(-tx * 72, -ty * 72);
    if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);
    player.vx = tx * 80; player.vy = ty * 80;
    if (NS.Gameplay) {
      NS.Gameplay.showToast(chuteId === 'valleyWestSlide' ? '滑进下阶红松深谷！' : '俯冲滑回爷爷木屋前院！');
    }
  }

  // =========================================================================
  // v3.3 自由爬犁滑行 (`freeSled`) + 野外篝火烤火推演昼夜 (`campfireRest`)
  // =========================================================================
  const freeSled = {
    active: false,
    vx: 0, vy: 0,
    speed: 0,
    heading: 0,
    tilt: 0,
    sprayTimer: 0,
    cooldown: 0,
    shownHint: false
  };

  const campfireRest = {
    active: false,
    campfire: null,
    tier: 1,
    elapsed: 0,
    dur: 2.1,
    startClock: 0,
    deltaClock: 0,
    toNight: true
  };

  function startFreeSled() {
    if (freeSled.active || sledRide.active || campfireRest.active || freeSled.cooldown > 0) return false;
    if (transition.phase !== 'idle' || (NS.Gameplay && NS.Gameplay.isBlockingWorld())) return false;
    if (Harvest && Harvest.isActive()) return false;

    const curSpd = Math.hypot(player.vx, player.vy);
    const hasIron = !!getUpgrades().ironSled;
    const dirX = curSpd > 14 ? (player.vx / curSpd) : (-player.facing || 1);
    const dirY = curSpd > 14 ? (player.vy / curSpd) : 0.12;
    const dLen = Math.hypot(dirX, dirY) || 1;
    const launchSpd = Math.max(hasIron ? 175 : 145, Math.min(hasIron ? 360 : 300, curSpd * 1.24));

    freeSled.active = true;
    freeSled.vx = (dirX / dLen) * launchSpd;
    freeSled.vy = (dirY / dLen) * launchSpd;
    freeSled.speed = launchSpd;
    freeSled.heading = Math.atan2(freeSled.vy, freeSled.vx);
    freeSled.tilt = 0;
    freeSled.sprayTimer = 0;
    sled.x = player.x; sled.y = player.y;
    sled.prevX = player.x; sled.prevY = player.y;
    sled.facing = freeSled.vx >= 0 ? 1 : -1;
    player.facing = freeSled.vx >= 0 ? -1 : 1;

    Audio.playFootstep('heavySnow');
    for (let k = 0; k < 8; k++) {
      snowDigPuffs.push({
        x: player.x + (Math.random() - 0.5) * 24, y: player.y + (Math.random() - 0.5) * 10,
        vx: -freeSled.vx * 0.25 + (Math.random() - 0.5) * 55, vy: -22 - Math.random() * 24, age: 0.06
      });
    }
    if (!freeSled.shownHint && NS.Gameplay) {
      freeSled.shownHint = true;
      NS.Gameplay.showToast('跃上木爬犁自由滑行！（方向键漂移，F / 空格下车）');
    }
    syncActionButtons(false);
    return true;
  }

  function stopFreeSled(bumped = false) {
    if (!freeSled.active) return false;
    const spd = freeSled.speed;
    const hx = Math.cos(freeSled.heading), hy = Math.sin(freeSled.heading);
    freeSled.active = false;
    freeSled.cooldown = 0.28;
    freeSled.tilt = 0;
    Audio.setSledGlideAudio(false, 0);
    Audio.playSnowThump(bumped ? 0.72 : 0.36);

    const puffN = bumped ? 12 : 7;
    for (let k = 0; k < puffN; k++) {
      snowDigPuffs.push({
        x: player.x + (Math.random() - 0.5) * 24, y: player.y + (Math.random() - 0.5) * 12,
        vx: hx * (25 + Math.random() * 45) + (Math.random() - 0.5) * 65,
        vy: -24 - Math.random() * 32, age: 0.05
      });
    }
    resetSledBehindPlayer(-hx * 68, -hy * 68);
    if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);
    player.vx = bumped ? -hx * 45 : hx * Math.min(85, spd * 0.35);
    player.vy = bumped ? -hy * 45 : hy * Math.min(85, spd * 0.35);
    syncActionButtons(false);
    return true;
  }

  function toggleFreeSled() {
    if (freeSled.active) return stopFreeSled(false);
    return startFreeSled();
  }

  function startCampfireTimeAdvance(cf, tier) {
    if (!cf || campfireRest.active || sledRide.active || transition.phase !== 'idle') return false;
    if (freeSled.active) stopFreeSled(false);

    let curClock = dynClimate.dayClock;
    if (!dynClimate.enabled) {
      curClock = currentMoodName === 'morning' ? 0.06
        : (currentMoodName === 'noon' ? 0.28
        : (currentMoodName === 'dusk' ? 0.56 : 0.78));
    }
    const curNight = currentMood.nightFactor || 0;
    const toNight = (curNight < 0.45 && currentMoodName !== 'dusk' && currentMoodName !== 'night');
    const targetClock = toNight ? 0.78 : 0.06;
    let delta = targetClock - curClock;
    if (delta <= 0.05) delta += 1.0;

    campfireRest.active = true;
    campfireRest.campfire = cf;
    campfireRest.tier = tier || 1;
    campfireRest.elapsed = 0;
    campfireRest.dur = tier >= 2 ? 1.85 : 2.15;
    campfireRest.startClock = curClock;
    campfireRest.deltaClock = delta;
    campfireRest.toNight = toNight;

    player.vx = 0; player.vy = 0;
    player.facing = (cf.x >= player.x) ? -1 : 1;
    clearAllInputs();
    if (Audio && Audio.playTimeAdvanceChime) Audio.playTimeAdvanceChime(toNight);
    if (NS.Gameplay) {
      NS.Gameplay.showToast(toNight ? '围炉烤火静待入夜…' : '围炉守夜静候天明…');
    }
    syncActionButtons(false);
    return true;
  }

  function isPointInObstacle(x, y, pad = 2) {
    const cs = curScene.circleColliders;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const dx = x - c.x, dy = (y - c.y) * 1.25;
      const rr = c.r + pad;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    const bs = curScene.boxColliders;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (x > b.minX - pad && x < b.maxX + pad && y > b.minY - pad && y < b.maxY + pad) return true;
    }
    return false;
  }

  function isPointOnWood(x, y) {
    if (!curScene || !curScene.def) return false;
    if (curScene.def.overlookDeck) {
      const dk = curScene.def.overlookDeck;
      if (Math.abs(x - dk.x) <= dk.w * 0.5 + 4 && Math.abs(y - dk.y) <= dk.h * 0.5 + 4) return true;
    }
    if (curScene.def.stairFlights) {
      const fls = curScene.def.stairFlights;
      for (let fi = 0; fi < fls.length; fi++) {
        const fl = fls[fi];
        if (fl.style === 'stone') continue;
        const hitR = fl.treadW * 0.5 + 4;
        for (let si = 0; si < fl.steps.length; si++) {
          const st = fl.steps[si];
          if (Math.hypot(x - st.x, y - st.y) < hitR) return true;
        }
      }
    }
    if (Ecology && curScene.ecology && curScene.ecology.shortcuts) {
      const shs = curScene.ecology.shortcuts;
      for (let si = 0; si < shs.length; si++) {
        const sh = shs[si];
        if (Ecology.isUnlocked(sh.unlockKey) && Math.abs(x - sh.x) < 38 && y >= sh.topY - 6 && y <= sh.botY + 6) return true;
      }
    }
    return false;
  }

  function stampBootOrTrench(x, y, prevX, prevY, angle, heavy, depth, hasCrampons) {
    if (isPointInObstacle(x, y, 1) || isPointOnWood(x, y)) return;
    const onIceHere = !!(curScene.def.isOnIce && curScene.def.isOnIce(x, y));
    const tc = curScene.trCtx;

    if (onIceHere) {
      const cover = weather.lakeSnowCover;
      tc.save();
      tc.translate(x, y); tc.rotate(angle);
      if (cover < 0.36) {
        // 镜面裸冰：彻底告别违和深雪坑！冰爪留 3 枚清脆霜白细钉印，普通棉靴仅留极淡薄霜擦痕
        if (hasCrampons) {
          tc.fillStyle = 'rgba(42, 102, 152, 0.36)';
          [[-2.6, -2.0], [2.4, -1.6], [0.2, 2.2]].forEach(([px, py]) => {
            tc.beginPath(); tc.arc(px + 0.6, py + 0.7, 1.35, 0, Math.PI * 2); tc.fill();
          });
          tc.fillStyle = 'rgba(246, 254, 255, 0.82)';
          [[-2.6, -2.0], [2.4, -1.6], [0.2, 2.2]].forEach(([px, py]) => {
            tc.beginPath(); tc.arc(px, py, 1.15, 0, Math.PI * 2); tc.fill();
          });
        } else {
          tc.fillStyle = 'rgba(244, 253, 255, 0.22)';
          tc.beginPath(); tc.ellipse(0, 0, 4.2, 2.2, 0, 0, Math.PI * 2); tc.fill();
        }
      } else {
        // 覆雪冻湖：干爽浅薄浮雪脚印（露出下方冰青底色，无厚雪堤）
        const k = Math.min(1, (cover - 0.36) / 0.50);
        tc.fillStyle = `rgba(74, 142, 194, ${(0.24 + k * 0.24).toFixed(3)})`;
        tc.beginPath(); tc.ellipse(0, 0, 5.4, 3.3, 0, 0, Math.PI * 2); tc.fill();
        tc.strokeStyle = `rgba(246, 253, 255, ${(0.28 + k * 0.22).toFixed(3)})`;
        tc.lineWidth = 1.1;
        tc.stroke();
      }
      tc.restore();
      return;
    }

    if (depth < 0.20) return;
    if (depth > 0.54) {
      const w = 13 + (depth - 0.54) * 18;
      tc.save();
      tc.lineCap = 'round';
      tc.strokeStyle = 'rgba(255, 253, 248, 0.88)';
      tc.lineWidth = w + 10;
      tc.beginPath(); tc.moveTo(prevX, prevY + 1.5); tc.lineTo(x, y + 1.5); tc.stroke();
      tc.strokeStyle = 'rgba(130, 166, 208, 0.68)';
      tc.lineWidth = w;
      tc.beginPath(); tc.moveTo(prevX, prevY); tc.lineTo(x, y); tc.stroke();
      tc.restore();
      curScene.snowField.plowAt(x, y, 0.20);
    } else {
      tc.save();
      tc.translate(x, y); tc.rotate(angle);
      const s = (heavy ? 1.18 : 1.0) * (0.85 + depth * 0.4);
      tc.fillStyle = 'rgba(255, 253, 248, 0.72)';
      tc.beginPath(); tc.ellipse(1.6, 1.8, 8.2 * s, 5.5 * s, 0, 0, Math.PI * 2); tc.fill();
      tc.fillStyle = heavy ? 'rgba(128, 162, 204, 0.68)' : 'rgba(146, 178, 214, 0.56)';
      tc.beginPath(); tc.ellipse(0, 0, 6.8 * s, 4.4 * s, 0, 0, Math.PI * 2); tc.fill();
      tc.restore();
    }
  }

  function stampSledTrack(x1, y1, x2, y2, heavy, depth) {
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
    if (isPointInObstacle(mx, my, 2) || isPointOnWood(mx, my)) return;
    const onIceHere = !!(curScene.def.isOnIce && curScene.def.isOnIce(mx, my));
    const tc = curScene.trCtx;

    if (onIceHere) {
      const cover = weather.lakeSnowCover;
      tc.save();
      tc.lineCap = 'round';
      if (cover < 0.42) {
        // 冻湖裸冰：纤细晶莹的雪橇冰刃滑痕（1.4px 霜白细划痕 + 极淡冰蓝微影，彻底告别大白毛虫雪沟！）
        tc.strokeStyle = 'rgba(42, 102, 152, 0.20)';
        tc.lineWidth = heavy ? 2.0 : 1.5;
        tc.beginPath(); tc.moveTo(x1 + 0.8, y1 + 1.0); tc.lineTo(x2 + 0.8, y2 + 1.0); tc.stroke();
        tc.strokeStyle = heavy ? 'rgba(246, 254, 255, 0.68)' : 'rgba(242, 252, 255, 0.54)';
        tc.lineWidth = heavy ? 1.65 : 1.25;
        tc.beginPath(); tc.moveTo(x1, y1); tc.lineTo(x2, y2); tc.stroke();
      } else {
        // 覆雪冻湖：利落浅薄浮雪双轨（露出冰面淡青底色 + 柔薄霜缘）
        const k = Math.min(1, (cover - 0.42) / 0.52);
        tc.strokeStyle = `rgba(248, 253, 255, ${(0.24 + k * 0.26).toFixed(3)})`;
        tc.lineWidth = 3.8 + k * 2.2;
        tc.beginPath(); tc.moveTo(x1 + 0.8, y1 + 1.0); tc.lineTo(x2 + 0.8, y2 + 1.0); tc.stroke();
        tc.strokeStyle = `rgba(68, 138, 192, ${(0.28 + k * 0.24).toFixed(3)})`;
        tc.lineWidth = 2.0 + k * 1.4;
        tc.beginPath(); tc.moveTo(x1, y1); tc.lineTo(x2, y2); tc.stroke();
      }
      tc.restore();
      return;
    }

    if (depth < 0.18) return;
    const w = (heavy ? 8.2 : 5.0) * (0.75 + depth * 0.65);
    tc.save();
    tc.lineCap = 'round';
    tc.strokeStyle = 'rgba(255, 253, 248, 0.82)';
    tc.lineWidth = w * 2.0;
    tc.beginPath(); tc.moveTo(x1 + 1.5, y1 + 1.8); tc.lineTo(x2 + 1.5, y2 + 1.8); tc.stroke();
    tc.strokeStyle = heavy ? 'rgba(116, 152, 198, 0.72)' : 'rgba(142, 176, 214, 0.54)';
    tc.lineWidth = w;
    tc.beginPath(); tc.moveTo(x1, y1); tc.lineTo(x2, y2); tc.stroke();
    tc.restore();
    if (depth > 0.56) curScene.snowField.plowAt(mx, my, 0.14);
  }

  function stampSnowCrater(x, y, rad) {
    const tc = curScene.trCtx;
    tc.save();
    tc.fillStyle = 'rgba(255, 253, 249, 0.90)';
    tc.beginPath(); tc.ellipse(x, y + 2, rad + 6, rad * 0.60 + 4, 0, 0, Math.PI * 2); tc.fill();
    tc.fillStyle = 'rgba(134, 168, 208, 0.52)';
    tc.beginPath(); tc.ellipse(x, y, rad * 0.78, rad * 0.44, 0, 0, Math.PI * 2); tc.fill();
    tc.restore();
  }

  function stampExcavation(x, y, kind) {
    const tc = curScene.trCtx;
    tc.save();
    if (kind === 'ginseng') {
      tc.fillStyle = 'rgba(255, 253, 249, 0.90)';
      tc.beginPath(); tc.ellipse(x, y + 2, 34, 21, 0, 0, Math.PI * 2); tc.fill();
      tc.fillStyle = 'rgba(84, 58, 42, 0.72)';
      tc.beginPath(); tc.ellipse(x, y, 22, 14, 0, 0, Math.PI * 2); tc.fill();
    } else if (kind === 'treeFall') {
      tc.fillStyle = 'rgba(255, 253, 249, 0.88)';
      tc.beginPath(); tc.ellipse(x, y + 3, 86, 26, 0.04, 0, Math.PI * 2); tc.fill();
      tc.fillStyle = 'rgba(134, 168, 208, 0.46)';
      tc.beginPath(); tc.ellipse(x, y, 72, 16, 0.04, 0, Math.PI * 2); tc.fill();
    } else if (kind === 'icehole') {
      tc.fillStyle = 'rgba(232, 246, 255, 0.90)';
      tc.beginPath(); tc.ellipse(x, y + 2, 32, 21, 0, 0, Math.PI * 2); tc.fill();
      tc.fillStyle = 'rgba(28, 92, 122, 0.85)';
      tc.beginPath(); tc.ellipse(x, y, 22, 14, 0, 0, Math.PI * 2); tc.fill();
    } else {
      tc.fillStyle = 'rgba(196, 232, 252, 0.72)';
      tc.beginPath(); tc.ellipse(x, y + 2, 28, 17, 0, 0, Math.PI * 2); tc.fill();
      tc.fillStyle = 'rgba(62, 72, 92, 0.65)';
      tc.beginPath(); tc.ellipse(x, y, 18, 11, 0, 0, Math.PI * 2); tc.fill();
    }
    tc.restore();
  }

  function stampDogPaw(x, y, angle) {
    if (isPointInObstacle(x, y, 1) || isPointOnWood(x, y)) return;
    if (curScene.def.isOnIce && curScene.def.isOnIce(x, y) && weather.lakeSnowCover < 0.38) return;
    const tc = curScene.trCtx;
    tc.save();
    tc.translate(x, y); tc.rotate(angle);
    tc.fillStyle = 'rgba(148, 179, 214, 0.54)';
    tc.beginPath();
    tc.arc(0, 0, 3.2, 0, Math.PI * 2);
    tc.arc(4.2, -2.5, 1.7, 0, Math.PI * 2);
    tc.arc(4.8, 0, 1.7, 0, Math.PI * 2);
    tc.arc(4.2, 2.5, 1.7, 0, Math.PI * 2);
    tc.fill();
    tc.restore();
  }

  let refillTimer = 0;


  function stampAnimalTrack(x, y, ang, kind) {
    if (!curScene || !curScene.trCtx) return;
    const tc = curScene.trCtx;
    tc.save();
    tc.translate(x, y);
    tc.rotate(ang);
    tc.fillStyle = 'rgba(122, 156, 198, 0.58)';
    if (kind === 'hare') {
      tc.beginPath();
      tc.ellipse(5, -4, 3.8, 2.0, 0.15, 0, Math.PI * 2);
      tc.ellipse(5,  4, 3.8, 2.0, -0.15, 0, Math.PI * 2);
      tc.ellipse(-4, -1.5, 2.2, 1.6, 0, 0, Math.PI * 2);
      tc.ellipse(-7,  1.5, 2.2, 1.6, 0, 0, Math.PI * 2);
      tc.fill();
    } else {
      tc.beginPath();
      tc.ellipse(3, -3, 2.6, 1.8, 0, 0, Math.PI * 2);
      tc.ellipse(-3, 3, 2.6, 1.8, 0, 0, Math.PI * 2);
      tc.fill();
    }
    tc.restore();
  }

  function getUpgrades() {
    return (NS.Gameplay && NS.Gameplay.state && NS.Gameplay.state.upgrades) ? NS.Gameplay.state.upgrades : {};
  }
  function getJournalBonuses() {
    if (NS.Journal && NS.Journal.getMilestoneBonuses) return NS.Journal.getMilestoneBonuses();
    return { staminaRegenMul: 1.0, lanternRangeMul: 1.0, meltSpeedMul: 1.0, speedMul: 1.0, coldResistMul: 1.0, isLegend: false };
  }

  function getEcologyHooks() {
    return {
      stampAnimalTrack,
      revealFog: (x, y, r) => { if (curScene) curScene.markVisited(x, y, r); },
      requestSave: () => requestAutoSave(),
      switchScene: (tgt, sp, land, txt) => switchScene(tgt, sp, land, txt),
      startCampfireTimeAdvance: (cf, tier) => startCampfireTimeAdvance(cf, tier),
      getPlayerPos: () => ({ x: player.x, y: player.y })
    };
  }

  function sampleCreekPoint(pts, u) {
    if (!pts || pts.length === 0) return { x: 2112, y: 898 };
    const clamped = Math.max(0, Math.min(1, u));
    const idxF = clamped * (pts.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const frac = idxF - i0;
    return {
      x: pts[i0].x + (pts[i1].x - pts[i0].x) * frac,
      y: pts[i0].y + (pts[i1].y - pts[i0].y) * frac
    };
  }

  function spawnCreekDriftItem(scInst, initialU) {
    const pts = scInst && scInst.def && scInst.def.waterfallOutflowPts;
    if (!pts || pts.length < 2) return null;
    const roll = Math.random();
    const iceboxLoot = [
      { id: 'tianchi_drift_jade', name: '冰封天池原玉', category: 'stone', basePrice: 112, qualityLabel: '冰块盲盒', iconType: 'jade' },
      { id: 'ancient_coins',      name: '冰封古铜钱串', category: 'stone', basePrice: 118, qualityLabel: '冰块盲盒', iconType: 'antique' },
      { id: 'lenok_fish',         name: '冻晕细鳞冷水鱼', category: 'fish', basePrice: 112, qualityLabel: '冰块盲盒', iconType: 'fish' }
    ];
    const spec = roll < 0.24
      ? {
          kind: 'icebox',
          item: iceboxLoot[Math.floor(Math.random() * iceboxLoot.length)]
        }
      : (roll < 0.48
        ? {
            kind: 'jade',
            item: { id: 'tianchi_drift_jade', name: '天池冲落原玉', category: 'stone', basePrice: 88, qualityLabel: '天池急流冲玉', iconType: 'jade' }
          }
        : (roll < 0.76
          ? {
              kind: 'pinecone',
              item: { id: 'pine_cone', name: '饱满红松塔', category: 'herb', basePrice: 24, qualityLabel: '天池顺流', iconType: 'pinecone' }
            }
          : {
              kind: 'wood',
              item: { id: 'birch_wood', name: '山涧浮桦木', category: 'wood', basePrice: 18, qualityLabel: '瀑流冲木', iconType: 'wood' }
            }));
    const u0 = typeof initialU === 'number' ? initialU : 0.03;
    const pos = sampleCreekPoint(pts, u0);
    const obj = {
      u: u0,
      speedU: 0.068 + Math.random() * 0.016,
      bobPhase: Math.random() * 6.28,
      swayAmp: 5 + Math.random() * 4,
      x: pos.x,
      y: pos.y,
      kind: spec.kind,
      item: spec.item
    };
    scInst.driftItems.push(obj);
    return obj;
  }

  function catchCreekDriftItem(idx) {
    if (!curScene || !curScene.driftItems || idx < 0 || idx >= curScene.driftItems.length) return false;
    const di = curScene.driftItems.splice(idx, 1)[0];
    Audio.playWaterSplash(0.95);
    Audio.playHarvestSuccess();
    for (let k = 0; k < 10; k++) {
      snowDigPuffs.push({
        x: di.x + (Math.random() - 0.5) * 14,
        y: di.y - 2,
        vx: (Math.random() - 0.5) * 76,
        vy: -38 - Math.random() * 34,
        age: 0.1
      });
    }
    caughtDriftEffects.push({
      x0: di.x, y0: di.y - 6,
      kind: di.kind,
      age: 0, life: 0.52
    });
    if (NS.Gameplay) {
      NS.Gameplay.addItemsToBag([Object.assign({}, di.item)]);
      if (di.kind === 'icebox' && Audio.playIceCrack) Audio.playIceCrack(0.85);
      NS.Gameplay.showToast(di.kind === 'icebox' ? `震碎天池浮冰盲盒！获 ${di.item.name}` : `顺水捞获：${di.item.name}`);
    }
    return true;
  }

  function decaySnowTracks(dt, snowDensityVal, gustStrength) {
    if (snowDensityVal < 0.16) return;
    refillTimer += dt;
    const interval = snowDensityVal >= 1.25 ? 0.22 : 0.42;
    if (refillTimer < interval) return;
    refillTimer = 0;
    const bliz = Math.max(0, (snowDensityVal - 0.9) / 1.1);
    const alpha = snowDensityVal < 1.0 ? (0.0055 * snowDensityVal) : (0.016 + bliz * 0.044 + gustStrength * 0.024);
    const tc = curScene.trCtx;
    tc.save();
    tc.globalCompositeOperation = 'destination-out';
    tc.fillStyle = `rgba(0, 0, 0, ${Math.min(0.11, alpha)})`;
    tc.fillRect(0, 0, curScene.def.width, curScene.def.height);
    tc.restore();
  }

  const fallingClumps = [];
  function triggerTreeSnowDrop(treeProp, byPlayerTap) {
    if (!treeProp || !treeProp.isTree || treeProp.snowLoad < 0.22 || treeProp.shakeCooldown > 0) return false;
    const dropAmt = Math.min(treeProp.snowLoad, byPlayerTap ? 0.68 : 0.48);
    treeProp.snowLoad = Math.max(0.04, treeProp.snowLoad - dropAmt);
    treeProp.bounceVel = byPlayerTap ? (0.28 + dropAmt * 0.12) : (0.16 + dropAmt * 0.10);
    treeProp.shakeCooldown = byPlayerTap ? 1.3 : 2.2;

    const canopyH = (treeProp.kind === 'birch' ? 155 : (treeProp.isAlpine ? 105 : 145)) * treeProp.scale;
    const landX = treeProp.x + (Math.random() - 0.5) * 68 * treeProp.scale;
    const landY = treeProp.y + 14 + Math.random() * 24;
    const naturalConeChance = !byPlayerTap && !treeProp.isAlpine && treeProp.kind !== 'birch' && curScene.droppedItems.length < 8 && Math.random() < 0.24;
    fallingClumps.push({
      x: landX + (Math.random() - 0.5) * 14,
      y: treeProp.y - canopyH,
      landX, landY,
      vy: 45,
      r: 11 + dropAmt * 13,
      fromPlayer: byPlayerTap,
      mayDropCone: (byPlayerTap && !treeProp.isAlpine && curScene.droppedItems.length < 8 && Math.random() < 0.68) || naturalConeChance
    });

    for (let k = 0; k < 7; k++) {
      branchSnowPuffs.push({
        x: landX + (Math.random() - 0.5) * 44,
        y: treeProp.y - canopyH + (Math.random() - 0.5) * 28,
        vx: (Math.random() - 0.5) * 60 - weather.blizzard * 65,
        vy: 15 + Math.random() * 45,
        r: 2.6 + Math.random() * 3.0,
        age: 0, life: 0.75 + Math.random() * 0.4
      });
    }
    return true;
  }

  // ============================================================
  // 3. 碰撞解析（含三阶中段悬崖阻挡）与气候粒子状态
  // ============================================================
  function clampToMountainGround(nx, ny, padX = 185) {
    nx = Math.max(padX, Math.min(curScene.def.width - padX, nx));
    const maxY = curScene.def.southCliffY(nx) - 18;
    const normalMinY = curScene.def.northWallY(nx) + 22;

    // ④ 幕天池雪夜极光冰径与湖心秘礁平滑通行判定（零瞬移回弹！）
    if (curScene.def.auroraBridge && curScene.def.auroraIslet && Ecology && Ecology.isAuroraBridgeOpen && Ecology.isAuroraBridgeOpen()) {
      const ab = curScene.def.auroraBridge;
      const ai = curScene.def.auroraIslet;
      if (ny < normalMinY) {
        const dxI = (nx - ai.x) / ai.rx;
        const dyI = (ny - ai.y) / ai.ry;
        const inIslet = (dxI * dxI + dyI * dyI) <= 1.0;
        const inBridge = Math.abs(nx - ab.x) <= ab.halfW && ny >= ab.yNorth && ny <= ab.ySouth;
        if (inIslet || inBridge) {
          return [nx, Math.min(maxY, ny)];
        }
        // 在冰径或秘礁高度区向外迈出边界时，顺滑贴沿收拢到冰径或秘礁边缘
        if (ny <= ab.yNorth + 16) {
          const ang = Math.atan2((ny - ai.y) / ai.ry, (nx - ai.x) / ai.rx);
          const cx = ai.x + Math.cos(ang) * (ai.rx - 2);
          const cy = ai.y + Math.sin(ang) * (ai.ry - 2);
          return [cx, cy];
        }
        if (Math.abs(nx - ab.x) < ab.halfW + 46) {
          return [Math.max(ab.x - ab.halfW, Math.min(ab.x + ab.halfW, nx)), Math.max(ab.yNorth, ny)];
        }
      }
    }

    ny = Math.max(normalMinY, Math.min(maxY, ny));
    if (curScene.def.resolveMidCliffCollision) {
      [nx, ny] = curScene.def.resolveMidCliffCollision(nx, ny, 14);
      const minY2 = curScene.def.northWallY(nx) + 22;
      const maxY2 = curScene.def.southCliffY(nx) - 18;
      ny = Math.max(minY2, Math.min(maxY2, ny));
    }
    return [nx, ny];
  }

  function resolveBoxCollisions(nx, ny, radius) {
    const bs = curScene.boxColliders;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      const cx = Math.max(b.minX, Math.min(b.maxX, nx));
      const cy = Math.max(b.minY, Math.min(b.maxY, ny));
      const dx = nx - cx, dy = ny - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) {
        if (dist > 0.001) {
          nx = cx + (dx / dist) * radius;
          ny = cy + (dy / dist) * radius;
        } else {
          const dTop = Math.abs(ny - b.minY), dBot = Math.abs(b.maxY - ny);
          const dLeft = Math.abs(nx - b.minX), dRight = Math.abs(b.maxX - nx);
          const m = Math.min(dTop, dBot, dLeft, dRight);
          if (m === dBot) ny = b.maxY + radius;
          else if (m === dTop) ny = b.minY - radius;
          else if (m === dLeft) nx = b.minX - radius;
          else nx = b.maxX + radius;
        }
      }
    }
    return [nx, ny];
  }

  function resolveCircleCollisions(nx, ny, radius, desiredDx = 0, desiredDy = 0, slideStrength = 0) {
    const cs = curScene.circleColliders;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        const dx = nx - c.x, dy = (ny - c.y) * 1.25;
        const dist = Math.hypot(dx, dy);
        const minD = c.r + radius;
        if (dist < minD) {
          const ux = dist > 0.001 ? dx / dist : 1;
          const uy = dist > 0.001 ? dy / dist : 0;
          const push = minD - dist;
          nx += ux * push;
          ny += (uy * push) / 1.25;
          if (slideStrength > 0 && (desiredDx !== 0 || desiredDy !== 0)) {
            const tx = -uy, ty = ux;
            const dotT = desiredDx * tx + desiredDy * ty;
            const sign = Math.abs(dotT) > 0.01 ? (dotT > 0 ? 1 : -1) : 1;
            nx += tx * sign * slideStrength;
            ny += (ty * sign * slideStrength) / 1.25;
          }
        }
      }
    }
    return [nx, ny];
  }

  const flakes = [];
  for (let i = 0; i < 340; i++) {
    const layer = i < 85 ? 1 : 0;
    flakes.push({
      x: Math.random() * 1920, y: Math.random() * 1080,
      r: layer ? (3.0 + Math.random() * 2.5) : (1.4 + Math.random() * 1.8),
      vx: -(22 + Math.random() * 26) * (layer ? 1.35 : 0.85),
      vy: (38 + Math.random() * 34) * (layer ? 1.3 : 0.85),
      wobble: Math.random() * 6.28, layer
    });
  }

  const driftStreaks = [];
  for (let i = 0; i < 42; i++) {
    driftStreaks.push({
      x: Math.random() * 1920, y: Math.random() * 1080,
      len: 120 + Math.random() * 200, speed: 340 + Math.random() * 300,
      thickness: 1.6 + Math.random() * 2.4, alpha: 0.15 + Math.random() * 0.22,
      phase: Math.random() * 6.28
    });
  }

  const weather = {
    blizzard: 0, gust: 0, gustTarget: 0, gustTimer: 2.2,
    gustWaveX: 0, clumpDropTimer: 0, warmMoteTimer: 0,
    lakeSnowCover: 0.28,
    rainbowAlpha: 0,
    rainbowToastShown: false
  };
  const caughtDriftEffects = [];

  const frostCornerCanvas = document.createElement('canvas');
  frostCornerCanvas.width = 512; frostCornerCanvas.height = 384;
  (function paintFrostCorners() {
    const fc = frostCornerCanvas.getContext('2d');
    const W = 512, H = 384;
    [[0, 0], [W, 0], [0, H], [W, H]].forEach(([cx, cy]) => {
      const g = fc.createRadialGradient(cx, cy, 10, cx, cy, 190);
      g.addColorStop(0.0, 'rgba(225, 243, 255, 0.84)');
      g.addColorStop(0.45, 'rgba(182, 218, 248, 0.42)');
      g.addColorStop(1.0, 'rgba(154, 198, 236, 0)');
      fc.fillStyle = g; fc.fillRect(0, 0, W, H);
    });
  })();

  const smokePuffs = [];
  for (let i = 0; i < 10; i++) smokePuffs.push({ age: i / 10 });
  const breathPuffs = [];
  const snowDigPuffs = [];
  const branchSnowPuffs = [];
  const warmthMotes = [];
  const steamPuffs = [];
  const sonarRings = [];

  function spawnSonar(x, y, type) {
    sonarRings.push({
      x, y, age: 0,
      maxR: type === 'treasure' ? 165 : 108,
      color: type === 'treasure' ? '#f3a43b' : '#7ba4d8'
    });
  }

  // ============================================================
  // 4. 氛围调参、纯图形移动端动作键与环境视觉暗示
  // ============================================================
  const MOODS = {
    morning: {
      skyHex: [200, 214, 235], shadowVec: [142, 148, 194], overlayRgba: [255, 224, 178, 0.11],
      skyBg: '#c8d6eb', shadowRgb: '142, 148, 194', shadowAlpha: 0.34, overlay: 'rgba(255, 224, 178, 0.11)',
      lanternAlpha: 0.42, nightFactor: 0.0, sunAngle: -38, sunLen: 1.25
    },
    noon: {
      skyHex: [183, 210, 239], shadowVec: [118, 152, 196], overlayRgba: [255, 255, 255, 0.0],
      skyBg: '#b7d2ef', shadowRgb: '118, 152, 196', shadowAlpha: 0.30, overlay: 'rgba(255, 255, 255, 0)',
      lanternAlpha: 0.25, nightFactor: 0.0, sunAngle: 32, sunLen: 1.10
    },
    dusk: {
      skyHex: [157, 160, 200], shadowVec: [101, 104, 158], overlayRgba: [132, 112, 176, 0.19],
      skyBg: '#9da0c8', shadowRgb: '101, 104, 158', shadowAlpha: 0.42, overlay: 'rgba(132, 112, 176, 0.19)',
      lanternAlpha: 0.68, nightFactor: 0.26, sunAngle: 52, sunLen: 1.40
    },
    night: {
      skyHex: [24, 36, 68], shadowVec: [38, 52, 92], overlayRgba: [18, 28, 58, 0.24],
      skyBg: '#182444', shadowRgb: '38, 52, 92', shadowAlpha: 0.48, overlay: 'rgba(18, 28, 58, 0.24)',
      lanternAlpha: 0.96, nightFactor: 1.0, sunAngle: -22, sunLen: 0.85
    }
  };

  // 雪夜柔光提灯遮罩离屏画布（1/2 分辨率，144Hz 零卡顿实现吉卜力雪夜提灯凿光！）
  const nightMaskCanvas = document.createElement('canvas');
  nightMaskCanvas.width = 640; nightMaskCanvas.height = 360;
  const nightMaskCtx = nightMaskCanvas.getContext('2d');
  const nightStars = [];
  for (let i = 0; i < 48; i++) {
    nightStars.push({
      u: (i * 0.193 + 0.07) % 1,
      v: 0.02 + ((i * 0.371) % 0.26),
      r: 1.1 + (i % 3) * 0.65,
      phase: i * 1.47
    });
  }

  // ============================================================
  // 4.0 动态天象演化系统（五阶真实山岳气候 + 连续冬日日照循环）
  // ============================================================
  // 降雪量 (density: 0..2) 与 山风风力 (wind: 0..1) 彻底解耦：支持「静林鹅毛大雪」与「晴日干冷强风」！
  const WEATHER_REGIMES = [
    { id: 'sunny',     name: '晴雪静风',   density: 0.04, wind: 0.08, minDur: 38, maxDur: 62 },
    { id: 'dryWind',   name: '晴空寒风',   density: 0.08, wind: 0.68, minDur: 32, maxDur: 52 },
    { id: 'flurry',    name: '林间轻雪',   density: 0.58, wind: 0.16, minDur: 44, maxDur: 74 },
    { id: 'heavyCalm', name: '静林鹅毛雪', density: 1.48, wind: 0.14, minDur: 42, maxDur: 68 },
    { id: 'squall',    name: '山谷风雪',   density: 1.32, wind: 0.62, minDur: 32, maxDur: 52 },
    { id: 'blizzard',  name: '长白白毛风', density: 1.88, wind: 0.96, minDur: 28, maxDur: 46 }
  ];

  const WEATHER_PILL_SVGS = {
    clear: `<svg viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="5.5" fill="#ffd466" stroke="#3b261d" stroke-width="2"/>
      <path d="M14 3.5v2.8M14 21.7v2.8M3.5 14h2.8M21.7 14h2.8M6.6 6.6l2 2M19.4 19.4l2 2M21.4 6.6l-2 2M8.6 19.4l-2 2" stroke="#ffe599" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    light: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M7.5 16.5h13a3.6 3.6 0 0 0 .3-7.2 4.8 4.8 0 0 0-9.1-1.3A3.5 3.5 0 0 0 7.5 16.5Z" fill="#eef6ff" stroke="#3b261d" stroke-width="1.9" stroke-linejoin="round"/>
      <circle cx="10" cy="21" r="1.7" fill="#fffdf8"/><circle cx="15" cy="23" r="1.7" fill="#fffdf8"/><circle cx="19.5" cy="20.5" r="1.7" fill="#fffdf8"/>
    </svg>`,
    heavy: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M7 15.5h14a3.5 3.5 0 0 0 .3-7 4.7 4.7 0 0 0-9-1.2A3.4 3.4 0 0 0 7 15.5Z" fill="#d3e6f8" stroke="#3b261d" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M9.5 19l-1 4.5M14.5 19l-1 5M19.5 19l-1 4.5" stroke="#fffdf8" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
    blizzard: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M4.5 10.5h14.5a3 3 0 1 0-2.5-4.6M3.5 15h18a3 3 0 1 1-2.5 4.6M6 19.5h10" stroke="#e6f5ff" stroke-width="2.3" stroke-linecap="round"/>
      <circle cx="8" cy="7" r="1.5" fill="#fffdf8"/><circle cx="22.5" cy="10.5" r="1.6" fill="#fffdf8"/><circle cx="20" cy="22.5" r="1.5" fill="#fffdf8"/>
    </svg>`
  };

  let currentMoodName = 'noon';
  let currentMood = Object.assign({}, MOODS.noon);
  let sunAngleDeg = 32;
  let sunLenFactor = 1.10;
  let snowDensity = 0.62;
  let windLevel = 0.18;

  const dynClimate = {
    enabled: true,
    regimeId: 'flurry',
    targetDensity: 0.62,
    targetWind: 0.18,
    holdTimer: 48,
    dayClock: 0.28,
    lastShadowRgbVec: [118, 152, 196],
    lastPillTier: '',
    uiSyncAccum: 0
  };

  function pickNextWeatherRegime(sceneId, prevId) {
    // 海拔越高的幕，强风与白毛风权重越高；山脚与冻湖常现静林鹅毛大雪！
    const weights = sceneId === 'summit'
      ? { sunny: 8,  dryWind: 22, flurry: 14, heavyCalm: 12, squall: 22, blizzard: 26 }
      : (sceneId === 'canyon'
        ? { sunny: 10, dryWind: 22, flurry: 16, heavyCalm: 14, squall: 24, blizzard: 18 }
        : (sceneId === 'lake'
          ? { sunny: 16, dryWind: 14, flurry: 24, heavyCalm: 22, squall: 16, blizzard: 10 }
          : { sunny: 22, dryWind: 10, flurry: 28, heavyCalm: 26, squall: 10, blizzard: 6 }));
    let total = 0;
    const pool = WEATHER_REGIMES.map(r => {
      const w = (weights[r.id] || 10) * (r.id === prevId ? 0.25 : 1.0);
      total += w;
      return { r, w };
    });
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].w;
      if (roll <= 0) return pool[i].r;
    }
    return WEATHER_REGIMES[1];
  }

  function lerpNum(a, b, u) { return a + (b - a) * u; }

  function updateWeatherPillVisual() {
    const pill = document.getElementById('weatherPill');
    if (!pill) return;
    const tier = windLevel >= 0.65 ? 'blizzard'
      : (snowDensity < 0.22 ? 'clear'
      : (snowDensity < 1.05 ? 'light' : 'heavy'));
    if (tier !== dynClimate.lastPillTier) {
      dynClimate.lastPillTier = tier;
      pill.innerHTML = WEATHER_PILL_SVGS[tier] || WEATHER_PILL_SVGS.light;
    }
  }

  function syncAutoWeatherUI() {
    const onBtn = document.getElementById('autoWeatherOnBtn');
    const offBtn = document.getElementById('autoWeatherOffBtn');
    const lbl = document.getElementById('autoWeatherVal');
    if (onBtn) onBtn.classList.toggle('active', dynClimate.enabled);
    if (offBtn) offBtn.classList.toggle('active', !dynClimate.enabled);
    if (lbl) lbl.textContent = dynClimate.enabled ? '自动' : '手动';
  }

  function applyBlendedDaylight(clockU) {
    // 0.00..0.28 morning->noon | 0.28..0.56 noon->dusk | 0.56..0.78 dusk->night | 0.78..1.00 night->morning
    let mA, mB, u;
    if (clockU < 0.28) {
      mA = MOODS.morning; mB = MOODS.noon; u = clockU / 0.28;
      currentMoodName = u < 0.45 ? 'morning' : 'noon';
    } else if (clockU < 0.56) {
      mA = MOODS.noon; mB = MOODS.dusk; u = (clockU - 0.28) / 0.28;
      currentMoodName = u < 0.55 ? 'noon' : 'dusk';
    } else if (clockU < 0.78) {
      mA = MOODS.dusk; mB = MOODS.night; u = (clockU - 0.56) / 0.22;
      currentMoodName = u < 0.48 ? 'dusk' : 'night';
    } else {
      mA = MOODS.night; mB = MOODS.morning; u = (clockU - 0.78) / 0.22;
      currentMoodName = u < 0.58 ? 'night' : 'morning';
    }
    const smooth = u * u * (3 - 2 * u);
    const skyR = Math.round(lerpNum(mA.skyHex[0], mB.skyHex[0], smooth));
    const skyG = Math.round(lerpNum(mA.skyHex[1], mB.skyHex[1], smooth));
    const skyB = Math.round(lerpNum(mA.skyHex[2], mB.skyHex[2], smooth));
    const shR  = Math.round(lerpNum(mA.shadowVec[0], mB.shadowVec[0], smooth));
    const shG  = Math.round(lerpNum(mA.shadowVec[1], mB.shadowVec[1], smooth));
    const shB  = Math.round(lerpNum(mA.shadowVec[2], mB.shadowVec[2], smooth));
    const ovR  = Math.round(lerpNum(mA.overlayRgba[0], mB.overlayRgba[0], smooth));
    const ovG  = Math.round(lerpNum(mA.overlayRgba[1], mB.overlayRgba[1], smooth));
    const ovB  = Math.round(lerpNum(mA.overlayRgba[2], mB.overlayRgba[2], smooth));
    const ovA  = lerpNum(mA.overlayRgba[3], mB.overlayRgba[3], smooth);

    currentMood.skyBg = `rgb(${skyR}, ${skyG}, ${skyB})`;
    currentMood.shadowRgb = `${shR}, ${shG}, ${shB}`;
    currentMood.shadowAlpha = lerpNum(mA.shadowAlpha, mB.shadowAlpha, smooth);
    currentMood.overlay = ovA > 0.004 ? `rgba(${ovR}, ${ovG}, ${ovB}, ${ovA.toFixed(3)})` : 'rgba(255, 255, 255, 0)';
    currentMood.lanternAlpha = lerpNum(mA.lanternAlpha, mB.lanternAlpha, smooth);
    currentMood.nightFactor = lerpNum(mA.nightFactor || 0, mB.nightFactor || 0, smooth);
    sunAngleDeg = lerpNum(mA.sunAngle, mB.sunAngle, smooth);
    sunLenFactor = lerpNum(mA.sunLen, mB.sunLen, smooth);

    // 仅当阴影色相明显变化时刷新阴影离屏色板（保障 144Hz 零卡顿！）
    const lv = dynClimate.lastShadowRgbVec;
    if (Math.abs(shR - lv[0]) + Math.abs(shG - lv[1]) + Math.abs(shB - lv[2]) >= 8) {
      lv[0] = shR; lv[1] = shG; lv[2] = shB;
      Sprites.recolorAllShadows(currentMood.shadowRgb);
    }
  }

  function stepDynamicClimate(dt) {
    if (!dynClimate.enabled) {
      updateWeatherPillVisual();
      return;
    }

    // 1) 自然演化的五阶风雪天气状态机
    dynClimate.holdTimer -= dt;
    if (dynClimate.holdTimer <= 0) {
      const next = pickNextWeatherRegime(curScene.def.id, dynClimate.regimeId);
      dynClimate.regimeId = next.id;
      dynClimate.targetDensity = next.density;
      dynClimate.targetWind = next.wind;
      dynClimate.holdTimer = next.minDur + Math.random() * (next.maxDur - next.minDur);
      if (!titleMode && NS.Gameplay && (next.id === 'blizzard' || next.id === 'sunny' || next.id === 'heavyCalm')) {
        const msg = next.id === 'blizzard' ? '山风骤紧，白毛风将至'
          : (next.id === 'heavyCalm' ? '林间无风，鹅毛大雪纷扬' : '云开雪霁，暖阳照林');
        NS.Gameplay.showToast(msg);
      }
    }
    snowDensity += (dynClimate.targetDensity - snowDensity) * Math.min(1, dt * 0.12);
    windLevel += (dynClimate.targetWind - windLevel) * Math.min(1, dt * 0.12);

    // 2) 缓慢流畅的冬日日照推移（~4.5 分钟完整清晨→晴雪→暮色循环）
    dynClimate.dayClock = (dynClimate.dayClock + dt / 270) % 1;
    applyBlendedDaylight(dynClimate.dayClock);

    // 3) 同步右上角纯图形天象徽章与展开态调参滑块
    updateWeatherPillVisual();
    dynClimate.uiSyncAccum += dt;
    if (dynClimate.uiSyncAccum >= 0.45) {
      dynClimate.uiSyncAccum = 0;
      if (snowSlider) snowSlider.value = snowDensity.toFixed(2);
      if (windSlider) windSlider.value = windLevel.toFixed(2);
      syncSnowUI();
      syncWindUI();
      if (sunAngleSlider) sunAngleSlider.value = Math.round(sunAngleDeg);
      if (sunLenSlider) sunLenSlider.value = sunLenFactor.toFixed(2);
      const sa = document.getElementById('sunAngleVal');
      const sl = document.getElementById('sunLenVal');
      if (sa) sa.textContent = Math.round(sunAngleDeg) + '°';
      if (sl) sl.textContent = sunLenFactor.toFixed(2) + '×';
      document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('active', b.dataset.mood === currentMoodName));
    }
  }
  let showSketchMap = true;
  let sketchCollapsed = window.innerWidth < 520;
  let titleMode = true;
  let autoSaveTimer = 0;

  // 移动端左手半透明手绘浮动虚拟摇杆状态（仅触控激活，平时完全隐身）
  const vJoy = {
    active: false,
    pointerId: null,
    originX: 0, originY: 0,
    curX: 0, curY: 0,
    dx: 0, dy: 0,
    mag: 0,
    sprinting: false,
    maxR: 56
  };

  const cam = { x: player.x, y: player.y - 24 };

  function clampCamera(cx, cy, z = effectiveZoom) {
    const sw = curScene.def.width, sh = curScene.def.height;
    const halfW = (viewW * 0.5) / z;
    const halfH = (viewH * 0.5) / z;
    const minX = Math.min(sw * 0.5, halfW);
    const maxX = Math.max(sw * 0.5, sw - halfW);
    const minY = Math.min(sh * 0.5, halfH);
    const maxY = Math.max(sh * 0.5, sh - halfH);
    return { x: Math.max(minX, Math.min(maxX, cx)), y: Math.max(minY, Math.min(maxY, cy)) };
  }

  function screenToWorld(sx, sy) {
    return { x: cam.x + (sx - viewW * 0.5) / effectiveZoom, y: cam.y + (sy - viewH * 0.5) / effectiveZoom };
  }

  // 右下角大号圆形按钮纯手绘 SVG 图形集（无字、无 Emoji）
  const CTX_ACTION_SVGS = {
    cabin: `<svg viewBox="0 0 44 44" width="38" height="38">
      <polygon points="8,21 22,10 36,21" fill="#fffdf8" stroke="#3b261d" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="11" y="20" width="22" height="14" rx="2" fill="#a8673e" stroke="#3b261d" stroke-width="2.4"/>
      <rect x="18" y="24" width="8" height="10" rx="1.5" fill="#ffd978" stroke="#3b261d" stroke-width="2.0"/>
    </svg>`,
    portalUp: `<svg viewBox="0 0 44 44" width="38" height="38">
      <polygon points="6,34 18,16 28,34" fill="#eef6ff" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="18,34 29,12 39,34" fill="#cfe4f8" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M22 28 V14 M16 19 L22 13 L28 19" fill="none" stroke="#fff9ea" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    portalDown: `<svg viewBox="0 0 44 44" width="38" height="38">
      <polygon points="6,32 18,16 28,32" fill="#eef6ff" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="18,32 29,14 39,32" fill="#cfe4f8" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M22 14 V28 M16 23 L22 29 L28 23" fill="none" stroke="#fff9ea" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    chute: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M8 14 L26 24 C30 26 34 25 36 22" fill="none" stroke="#3b261d" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M8 14 L26 24 C30 26 34 25 36 22" fill="none" stroke="#fff2d6" stroke-width="2.0" stroke-linecap="round"/>
      <path d="M12 12 L27 20 L25 23 L10 15 Z" fill="#c47a42" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <path d="M9 26 L21 32 M7 31 L16 35" stroke="#fff9eb" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
    </svg>`,
    chagaLadder: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M14 9 L14 35 M25 9 L25 35 M14 15 H25 M14 22 H25 M14 29 H25" stroke="#3b261d" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M14 9 L14 35 M25 9 L25 35 M14 15 H25 M14 22 H25 M14 29 H25" stroke="#f5d49c" stroke-width="1.9" stroke-linecap="round"/>
      <circle cx="31" cy="17" r="5.5" fill="#46332c" stroke="#2a1d19" stroke-width="2"/>
      <circle cx="31" cy="17" r="2.4" fill="#d9873d"/>
    </svg>`,
    chagaAxe: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M12 34 L28 14" stroke="#3b261d" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M12 34 L28 14" stroke="#c9864c" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M21 11 C28 9 34 12 34 19 C29 20 24 19 20 16 Z" fill="#e6eff8" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>`,
    ginseng: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M11 33 L28 14" stroke="#3b261d" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M11 33 L28 14" stroke="#faf0de" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="29" cy="13" r="3.4" fill="#faf0de" stroke="#3b261d" stroke-width="2.0"/>
      <path d="M21 22 Q29 24 31 32" fill="none" stroke="#e4483a" stroke-width="3.0" stroke-linecap="round"/>
      <circle cx="15" cy="14" r="3.2" fill="#e4483a" stroke="#3b261d" stroke-width="1.8"/>
    </svg>`,
    stone: `<svg viewBox="0 0 44 44" width="38" height="38">
      <polygon points="22,8 34,17 29,34 15,34 10,17" fill="#7ec9b0" stroke="#3b261d" stroke-width="2.6" stroke-linejoin="round"/>
      <polygon points="22,12 29,18 22,23 15,18" fill="#d8fff0"/>
      <path d="M32 9 L35 6 M36 14 L39 14" stroke="#fff8d6" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
    brake: `<svg viewBox="0 0 44 44" width="36" height="36">
      <rect x="13" y="13" width="18" height="18" rx="4" fill="#fff6e2" stroke="#3b261d" stroke-width="2.8"/>
    </svg>`,
    icefish: `<svg viewBox="0 0 44 44" width="38" height="38">
      <ellipse cx="22" cy="31" rx="13" ry="6" fill="#3a86a8" stroke="#fff6e2" stroke-width="2.2"/>
      <path d="M10 14 Q22 8 30 14 L23 29" fill="none" stroke="#3b261d" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M10 14 Q22 8 30 14" fill="none" stroke="#d89452" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M30 14 L23 29" fill="none" stroke="#f0f9ff" stroke-width="1.8"/>
      <circle cx="23" cy="28" r="3.6" fill="#e84b3c" stroke="#3b261d" stroke-width="1.8"/>
    </svg>`,
    honey: `<svg viewBox="0 0 44 44" width="38" height="38">
      <ellipse cx="23" cy="23" rx="11" ry="12" fill="#f0a638" stroke="#3b261d" stroke-width="2.6"/>
      <circle cx="20" cy="19" r="2.6" fill="#ffe17a"/><circle cx="26" cy="22" r="2.6" fill="#ffe17a"/><circle cx="21" cy="27" r="2.6" fill="#ffe17a"/>
      <path d="M10 31 L16 25" stroke="#3b261d" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M10 31 L16 25" stroke="#e4cbb0" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="15" cy="14" r="3.2" fill="#edf4fa" opacity="0.88"/>
    </svg>`,
    antler: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M9 31 Q19 24 34 19 M18 26 Q14 15 11 10 M26 22 Q29 13 34 9" fill="none" stroke="#3b261d" stroke-width="6.4" stroke-linecap="round"/>
      <path d="M9 31 Q19 24 34 19 M18 26 Q14 15 11 10 M26 22 Q29 13 34 9" fill="none" stroke="#f5ead6" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`,
    antique: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M9 32 L28 16" stroke="#3b261d" stroke-width="5.8" stroke-linecap="round"/>
      <path d="M9 32 L28 16" stroke="#8f5c3a" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="30" cy="14" rx="7" ry="5.2" fill="#ebb048" stroke="#3b261d" stroke-width="2.4"/>
      <path d="M15 13 L18 10 M20 9 L20 6" stroke="#fff7d6" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
    sulfur: `<svg viewBox="0 0 44 44" width="38" height="38">
      <polygon points="13,34 11,19 18,9 24,17 21,34" fill="#f3d249" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="21,34 23,15 29,7 33,18 29,34" fill="#ffe878" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M12 10 Q14 5 18 6 M26 6 Q30 3 33 7" fill="none" stroke="#eef9fb" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
    campfireIgnite: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M10 33 L34 26 M10 26 L34 33" stroke="#3b261d" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M10 33 L34 26 M10 26 L34 33" stroke="#b97846" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 8 Q32 17 28 27 Q22 30 16 27 Q12 17 22 8 Z" fill="#f27232" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M22 15 Q27 21 25 27 Q22 28 19 27 Q17 21 22 15 Z" fill="#ffe47a"/>
    </svg>`,
    campfireRest: `<svg viewBox="0 0 44 44" width="38" height="38">
      <circle cx="22" cy="22" r="14" fill="#2d426c" stroke="#3b261d" stroke-width="2.6"/>
      <path d="M24 12 A9 9 0 1 0 24 30 A7 7 0 1 1 24 12 Z" fill="#ffe17d"/>
      <circle cx="28" cy="16" r="2.2" fill="#fff8d6"/>
      <path d="M16 32 Q22 25 28 32" fill="#f58634" stroke="#3b261d" stroke-width="2.0"/>
    </svg>`,
    stoneLantern: `<svg viewBox="0 0 44 44" width="38" height="38">
      <path d="M11 18 Q22 8 33 18 Z" fill="#526078" stroke="#3b261d" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="14" y="18" width="16" height="11" rx="2.5" fill="#9efce8" stroke="#3b261d" stroke-width="2.4"/>
      <ellipse cx="22" cy="24" rx="3" ry="4" fill="#fff8d4"/>
      <rect x="18" y="29" width="8" height="6" fill="#526078" stroke="#3b261d" stroke-width="2.2"/>
      <rect x="13" y="34" width="18" height="4" rx="2" fill="#465266" stroke="#3b261d" stroke-width="2.0"/>
    </svg>`,
    snowLotus: `<svg viewBox="0 0 44 44" width="38" height="38">
      <ellipse cx="14" cy="28" rx="6" ry="11" transform="rotate(-32 14 28)" fill="#8ceeff" stroke="#2d5a76" stroke-width="2.0"/>
      <ellipse cx="30" cy="28" rx="6" ry="11" transform="rotate(32 30 28)" fill="#8ceeff" stroke="#2d5a76" stroke-width="2.0"/>
      <ellipse cx="22" cy="23" rx="6.5" ry="13" fill="#f4ffff" stroke="#2d5a76" stroke-width="2.2"/>
      <circle cx="22" cy="24" r="4.0" fill="#ffe87c" stroke="#9c6a1e" stroke-width="1.6"/>
    </svg>`,
    dogFetch: `<svg viewBox="0 0 44 44" width="38" height="38">
      <circle cx="21" cy="23" r="11" fill="#f2a24c" stroke="#3b261d" stroke-width="2.4"/>
      <path d="M12 18 L9 9 L18 14 Z" fill="#df8834" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M30 18 L33 9 L24 14 Z" fill="#df8834" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="17" cy="21" r="1.8" fill="#3b261d"/><circle cx="25" cy="21" r="1.8" fill="#3b261d"/>
      <polygon points="21,26 27,31 24,37 18,37 15,31" fill="#6ce6c4" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
    </svg>`
  };

  const ctxActionBtn = document.getElementById('ctxActionBtn');
  const tapActionBtn = document.getElementById('tapActionBtn');
  const sledActionBtn = document.getElementById('sledActionBtn');
  let lastActionKey = '';
  let lastTreeReady = false;

  function syncActionButtons(treeReady) {
    if (tapActionBtn && treeReady !== lastTreeReady) {
      lastTreeReady = treeReady;
      tapActionBtn.classList.toggle('tree-ready', treeReady);
    }
    if (sledActionBtn) {
      sledActionBtn.classList.toggle('sled-active', !!freeSled.active);
    }
    if (!ctxActionBtn) return;

    let key = '';
    if (sledRide.active || freeSled.active) {
      key = 'brake';
    } else if (currentContextPrompt) {
      const cp = currentContextPrompt;
      if (cp.kind === 'portal') key = (cp.portal.direction === 'up' || cp.portal.targetScene === 'summit') ? 'portalUp' : 'portalDown';
      else if (cp.kind === 'chute' || cp.kind === 'localChute') key = 'chute';
      else if (cp.kind === 'cabin') key = 'cabin';
      else if (cp.kind === 'chaga') key = cp.mode === 'ladder' ? 'chagaLadder' : 'chagaAxe';
      else if (cp.kind === 'ginseng') key = 'ginseng';
      else if (cp.kind === 'stone') key = 'stone';
      else if (cp.kind === 'icefish') key = 'icefish';
      else if (cp.kind === 'honey') key = 'honey';
      else if (cp.kind === 'antler') key = 'antler';
      else if (cp.kind === 'antique') key = 'antique';
      else if (cp.kind === 'sulfur') key = 'sulfur';
      else if (cp.kind === 'ecoCampfireIgnite') key = 'campfireIgnite';
      else if (cp.kind === 'ecoCampfireRest') key = 'campfireRest';
      else if (cp.kind === 'ecoStoneLantern') key = 'stoneLantern';
      else if (cp.kind === 'ecoSnowLotus') key = 'snowLotus';
      else if (cp.kind === 'ecoDogFetch') key = 'dogFetch';
      else if (cp.kind === 'ecoNightTreasure' || cp.kind === 'ecoIcicle' || cp.kind === 'ecoSanctuaryBreak') key = 'stone';
      else if (cp.kind === 'ecoSanctuaryPortal') key = 'portalUp';
      else if (cp.kind === 'ecoShortcut') key = 'chagaLadder';
    }

    if (key !== lastActionKey) {
      lastActionKey = key;
      if (key) {
        ctxActionBtn.innerHTML = CTX_ACTION_SVGS[key] || '';
        ctxActionBtn.classList.remove('hidden');
      } else {
        ctxActionBtn.classList.add('hidden');
      }
    }
  }

  let currentContextPrompt = null;

  function updateContextInteraction() {
    currentContextPrompt = null;
    if (sledRide.active || freeSled.active || campfireRest.active || transition.phase !== 'idle' || (NS.Gameplay && NS.Gameplay.isBlockingWorld())) {
      syncActionButtons(false);
      return;
    }

    // 检查身旁是否有可敲落积雪的大树（点亮次级敲棍键提示）
    let nearSnowTree = false;
    for (let i = 0; i < curScene.staticProps.length; i++) {
      const p = curScene.staticProps[i];
      if (p.isTree && p.snowLoad >= 0.22 && p.shakeCooldown <= 0 && Math.hypot(player.x - p.x, player.y - p.y) < 92) {
        nearSnowTree = true;
        break;
      }
    }

    const gp = NS.Gameplay;
    const def = curScene.def;

    // 1) 山口跨幕传送点（支持单幕双山口：下山/上山！）
    const portals = def.passPortals || (def.passPortal ? [def.passPortal] : []);
    for (let i = 0; i < portals.length; i++) {
      const pt = portals[i];
      if (Math.hypot(player.x - pt.x, player.y - pt.y) < pt.r) {
        currentContextPrompt = {
          kind: 'portal',
          portal: pt,
          x: pt.x, y: pt.y - 54,
          groundX: pt.x, groundY: pt.y
        };
        syncActionButtons(nearSnowTree);
        return;
      }
    }

    // 2) 顶幕跨幕速降雪槽
    if (def.expressChute && sledRide.cooldown <= 0 && Math.hypot(player.x - def.expressChute.start.x, player.y - def.expressChute.start.y) < 92) {
      currentContextPrompt = {
        kind: 'chute',
        chute: def.expressChute,
        x: def.expressChute.start.x, y: def.expressChute.start.y - 52,
        groundX: def.expressChute.start.x, groundY: def.expressChute.start.y
      };
      syncActionButtons(nearSnowTree);
      return;
    }

    // 3) 同幕自然雪坡滑道（第一幕西侧上阶→下阶红松深谷）
    if (def.localChutes && sledRide.cooldown <= 0) {
      for (let i = 0; i < def.localChutes.length; i++) {
        const ch = def.localChutes[i];
        if (Math.hypot(player.x - ch.start.x, player.y - ch.start.y) < 92) {
          currentContextPrompt = {
            kind: 'localChute',
            chute: ch,
            x: ch.start.x, y: ch.start.y - 52,
            groundX: ch.start.x, groundY: ch.start.y
          };
          syncActionButtons(nearSnowTree);
          return;
        }
      }
    }

    // 4) 爷爷木屋门口 -> 进屋围炉交易
    if (def.cabinPos && Math.hypot(player.x - def.cabinPos.x, player.y - (def.cabinPos.y + 30)) < 120) {
      currentContextPrompt = {
        kind: 'cabin',
        x: def.cabinPos.x, y: def.cabinPos.y - 122,
        groundX: def.cabinPos.x, groundY: def.cabinPos.y + 24
      };
      syncActionButtons(nearSnowTree);
      return;
    }

    // 5) 第一幕高茸老白桦
    if (def.heroBirchPos && gp && gp.state.birchState === 'intact' && Math.hypot(player.x - def.heroBirchPos.x, player.y - def.heroBirchPos.y) < 114) {
      const useLadder = gp.state.ladderLoaded && gp.state.equippedTool !== 'axe';
      currentContextPrompt = {
        kind: 'chaga',
        mode: useLadder ? 'ladder' : 'axe',
        x: def.heroBirchPos.x, y: def.heroBirchPos.y - 116,
        groundX: def.heroBirchPos.x, groundY: def.heroBirchPos.y
      };
      syncActionButtons(nearSnowTree);
      return;
    }

    // 5.2) v3.0 隐藏秘境破冰 / 跨幕暗道 / 可踢落回环捷径 / 崖壁嵌玉冰柱
    if (Ecology && curScene.ecology) {
      const ecoCtx = Ecology.findContextInteraction(curScene.ecology, player, { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern });
      if (ecoCtx) {
        currentContextPrompt = ecoCtx;
        syncActionButtons(nearSnowTree);
        return;
      }
    }

    // 5.5) 观瀑桥顺水捞山货（漂流物靠近观瀑桥/主角时可直接按 E / 主动作键 / 敲棍捞起）
    if (curScene.driftItems && curScene.driftItems.length > 0) {
      let bestIdx = -1, bestD = 98;
      for (let i = 0; i < curScene.driftItems.length; i++) {
        const di = curScene.driftItems[i];
        const d = Math.hypot(player.x - di.x, player.y - di.y);
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        const di = curScene.driftItems[bestIdx];
        currentContextPrompt = {
          kind: 'driftCatch',
          driftIdx: bestIdx,
          x: di.x, y: di.y - 34,
          groundX: di.x, groundY: di.y
        };
        syncActionButtons(nearSnowTree);
        return;
      }
    }

    // 6) 宝点采挖
    for (let i = 0; i < def.treasures.length; i++) {
      const sp = def.treasures[i];
      if (sp.kind === 'chaga' || sp.harvested) continue;
      if (sp.rainbowOnly && weather.rainbowAlpha < 0.32) continue;
      if (sp.rainbowOnly && weather.rainbowAlpha >= 0.32) sp.discovered = true;
      const d = Math.hypot(player.x - sp.x, player.y - sp.y);
      const localSnow = curScene.snowField.sampleDepth(sp.x, sp.y);
      const exposedByWind = sp.windReveal && localSnow < 0.34;
      if (exposedByWind) sp.discovered = true;

      const detectR = sp.kind === 'honey' ? 116 : (sp.discovered ? 108 : 78);
      if (d < detectR) {
        sp.discovered = true;
        const kindMap = {
          ginseng: 'ginseng',
          icefish: 'icefish',
          honey: 'honey',
          antler: 'antler',
          antique: 'antique',
          sulfur: 'sulfur'
        };
        const pKind = kindMap[sp.kind] || 'stone';
        const yOff = sp.kind === 'honey' ? 92 : 44;
        currentContextPrompt = {
          kind: pKind,
          spot: sp,
          x: sp.x, y: sp.y - yOff,
          groundX: sp.x, groundY: sp.y
        };
        syncActionButtons(nearSnowTree);
        return;
      }
    }

    syncActionButtons(nearSnowTree);
  }

  function triggerContextInteraction() {
    if (campfireRest.active) return true;
    if (sledRide.active) {
      finishSledRide();
      return true;
    }
    if (freeSled.active) {
      stopFreeSled(false);
      return true;
    }
    if (!currentContextPrompt) return false;
    const cp = currentContextPrompt;
    const gp = NS.Gameplay;
    clearAllInputs();

    if (cp.kind === 'portal') {
      const tgt = cp.portal.targetScene;
      const tgtDef = sceneDefs[tgt];
      const sp = (tgtDef && cp.portal.spawnKey && tgtDef[cp.portal.spawnKey])
        ? tgtDef[cp.portal.spawnKey]
        : (tgtDef ? tgtDef.defaultSpawn : null);
      switchScene(tgt, sp, false, cp.portal.crossingText || '');
      return true;
    }
    if (cp.kind === 'chute') {
      startSledRide(cp.chute, true);
      return true;
    }
    if (cp.kind === 'localChute') {
      startSledRide(cp.chute, false);
      return true;
    }
    if (cp.kind === 'cabin' && gp) {
      gp.openCabin();
      return true;
    }
    if (cp.kind === 'chaga' && gp && Harvest) {
      player.vx = 0; player.vy = 0;
      player.facing = (cp.groundX > player.x) ? -1 : 1;
      Harvest.startChaga({
        x: cp.groundX,
        y: cp.groundY,
        mode: cp.mode,
        onComplete(items, usedMode) {
          gp.addItemsToBag(items);
          const sp = curScene.def.treasures.find(t => t.kind === 'chaga');
          if (sp) { sp.discovered = true; sp.harvested = true; }
          if (usedMode === 'axe' && curScene.heroBirchProp) {
            gp.state.birchState = 'chopped';
            curScene.heroBirchProp.kind = 'prop';
            curScene.heroBirchProp.isTree = false;
            curScene.heroBirchProp.sprite = Sprites.stump;
            curScene.heroBirchProp.scale = 1.02;
            curScene.heroBirchProp.swayAmp = 0;
          } else if (curScene.heroBirchProp) {
            gp.state.birchState = 'harvested';
            curScene.heroBirchProp.sprite = Sprites.birches[0];
          }
        }
      });
      return true;
    }
    if (cp.kind === 'ginseng' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startGinseng({
        x: sp.x,
        y: sp.y,
        hasRootPouch: gp.state.upgrades.rootPouch,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (Ecology && curScene.ecology && (cp.kind === 'ecoSnowLotus' || cp.kind === 'ecoStoneLantern' || cp.kind === 'ecoDogFetch' || cp.kind === 'ecoNightTreasure' || cp.kind === 'ecoCampfireIgnite' || cp.kind === 'ecoCampfireRest' || cp.kind === 'ecoSanctuaryBreak' || cp.kind === 'ecoSanctuaryPortal' || cp.kind === 'ecoShortcut' || cp.kind === 'ecoIcicle')) {
      player.facing = (cp.groundX > player.x) ? -1 : 1;
      if (cp.kind !== 'ecoSanctuaryPortal' && cp.kind !== 'ecoCampfireRest') playerRig.triggerTap();
      return Ecology.triggerContextInteraction(curScene.ecology, cp, player, getEcologyHooks(), { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern });
    }
    if (cp.kind === 'driftCatch') {
      player.facing = (cp.groundX > player.x) ? -1 : 1;
      playerRig.triggerTap();
      return catchCreekDriftItem(cp.driftIdx);
    }
    if (cp.kind === 'stone' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startStone({
        x: sp.x,
        y: sp.y,
        kind: sp.kind,
        rainbow: !!sp.rainbowOnly,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (cp.kind === 'icefish' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startIceFish({
        x: sp.x, y: sp.y,
        deepLake: !!sp.deepLake,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (cp.kind === 'honey' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startHoney({
        x: sp.x, y: sp.y,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (cp.kind === 'antler' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startAntler({
        x: sp.x, y: sp.y,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (cp.kind === 'antique' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startAntique({
        x: sp.x, y: sp.y,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    if (cp.kind === 'sulfur' && gp && Harvest) {
      const sp = cp.spot;
      player.vx = 0; player.vy = 0;
      player.facing = (sp.x > player.x) ? -1 : 1;
      Harvest.startSulfur({
        x: sp.x, y: sp.y,
        onComplete(items) { sp.harvested = true; gp.addItemsToBag(items); }
      });
      return true;
    }
    return false;
  }

  function triggerStickTap() {
    let shookTree = false;
    for (let i = 0; i < curScene.staticProps.length; i++) {
      const p = curScene.staticProps[i];
      if (!p.isTree) continue;
      if (Math.hypot(player.x - p.x, player.y - p.y) < 94) {
        if (triggerTreeSnowDrop(p, true)) {
          shookTree = true;
          Audio.playFootstep('wood');
          break;
        }
      }
    }

    // v3.0 大地图物理开采（惊起雪雀引路、震落崖壁嵌玉冰柱、破开冰封隐藏秘境、踢落捷径木梯/便桥！）
    if (Ecology && curScene.ecology && Ecology.handleStickTap(curScene.ecology, player, getEcologyHooks(), { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern })) {
      playerRig.triggerTap();
      return true;
    }

    // 观瀑桥顺水捞山货：挥动索拨棍即可把漂过桥下的松塔/浮木/天池原玉挑上岸！
    if (curScene.driftItems && curScene.driftItems.length > 0) {
      let catchIdx = -1, bestD = 112;
      for (let i = 0; i < curScene.driftItems.length; i++) {
        const di = curScene.driftItems[i];
        const d = Math.hypot(player.x - di.x, player.y - di.y);
        if (d < bestD) { bestD = d; catchIdx = i; }
      }
      if (catchIdx >= 0) {
        player.facing = (curScene.driftItems[catchIdx].x > player.x) ? -1 : 1;
        playerRig.triggerTap();
        catchCreekDriftItem(catchIdx);
        return true;
      }
    }

    let hitSpot = null;
    for (let i = 0; i < curScene.def.treasures.length; i++) {
      const sp = curScene.def.treasures[i];
      if (sp.harvested) continue;
      if (sp.rainbowOnly && weather.rainbowAlpha < 0.32) continue;
      if (Math.hypot(player.x - sp.x, player.y - sp.y) < 170) { hitSpot = sp; break; }
    }
    const type = hitSpot ? 'treasure' : 'normal';
    if (hitSpot) {
      hitSpot.discovered = true;
      spawnSonar(hitSpot.x, hitSpot.y, 'treasure');
    }
    playerRig.triggerTap();
    if (hitSpot && hitSpot.kind === 'antique' && Audio.playMetalPing) {
      Audio.playMetalPing();
    } else {
      Audio.playStickTap(type);
    }
    spawnSonar(player.x, player.y, type);
    return shookTree;
  }

  // 右下角动作键绑定
  if (sledActionBtn) {
    sledActionBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      Audio.ensure();
      if (NS.Gameplay && NS.Gameplay.isBlockingWorld()) return;
      toggleFreeSled();
    });
  }
  if (tapActionBtn) {
    tapActionBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      Audio.ensure();
      if (NS.Gameplay && NS.Gameplay.isBlockingWorld()) return;
      if (sledRide.active) finishSledRide();
      else triggerStickTap();
    });
  }
  if (ctxActionBtn) {
    ctxActionBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      Audio.ensure();
      if (NS.Gameplay && NS.Gameplay.isBlockingWorld()) return;
      triggerContextInteraction();
    });
  }

  const harvestCancelBtn = document.getElementById('harvestCancelBtn');
  if (harvestCancelBtn) {
    harvestCancelBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (Harvest) Harvest.cancel();
    });
  }
  if (Harvest) {
    Harvest.setWorldHooks({
      onStateChange(inHarvest) {
        document.body.classList.toggle('in-harvest', !!inHarvest);
        if (harvestCancelBtn) harvestCancelBtn.classList.toggle('hidden', !inHarvest);
        if (inHarvest) setHudOpen(false);
      },
      stampExcavation
    });
  }

  // 输入与调参开关绑定（内置防卡键机制：处理中文 IME 吞 keyup、系统组合键、切后台、右键与按钮焦点）
  const keys = {};
  const imeKeyExpiry = {};
  let pointerTarget = null;
  let movePointerId = null;

  const MOVE_KEY_CODES = {
    KeyW: true, KeyA: true, KeyS: true, KeyD: true,
    ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true,
    ShiftLeft: true, ShiftRight: true
  };
  const KEY_LETTER_TO_CODE = {
    w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
    arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight'
  };

  function clearAllInputs() {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    Object.keys(imeKeyExpiry).forEach(k => { delete imeKeyExpiry[k]; });
    movePointerId = null;
    pointerTarget = null;
    vJoy.active = false;
    vJoy.pointerId = null;
    vJoy.dx = 0; vJoy.dy = 0; vJoy.mag = 0; vJoy.sprinting = false;
  }

  window.addEventListener('keydown', (e) => {
    if (titleMode) {
      if (galleryModal && galleryModal.classList.contains('open')) {
        if (e.code === 'Escape') galleryModal.classList.remove('open');
        return;
      }
      if (introCinematic.phase === 'playing' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        skipIntroCinematic();
        return;
      }
      if (introCinematic.phase === 'menu') {
        const navBtns = [titleStartBtn, titleNewBtn, titleReplayBtn].filter(b => b && !b.classList.contains('hidden'));
        if (navBtns.length > 0 && (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS')) {
          e.preventDefault();
          const curIdx = navBtns.findIndex(b => b.classList.contains('kbd-focus'));
          const delta = (e.code === 'ArrowUp' || e.code === 'KeyW') ? -1 : 1;
          const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + navBtns.length) % navBtns.length;
          navBtns.forEach((b, i) => b.classList.toggle('kbd-focus', i === nextIdx));
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const focused = navBtns.find(b => b.classList.contains('kbd-focus')) || titleStartBtn;
          if (focused) focused.click();
        }
      }
      return;
    }
    Audio.ensure();

    // 浏览器/系统组合快捷键（Ctrl/Alt/Win）不写入游戏移动键，防止系统拦截 keyup 导致一直向某方向卡走
    if (e.ctrlKey || e.altKey || e.metaKey) {
      clearAllInputs();
      return;
    }

    if (e.code === 'Escape') {
      clearAllInputs();
      if (NS.Journal && NS.Journal.isOpen()) NS.Journal.close();
      else if (Harvest && Harvest.isActive()) Harvest.cancel();
      else if (NS.Gameplay && NS.Gameplay.state.cabinOpen) NS.Gameplay.closeCabin();
      else setHudOpen(false);
      return;
    }
    if (e.code === 'KeyJ') {
      clearAllInputs();
      if (!(Harvest && Harvest.isActive()) && NS.Journal) NS.Journal.toggle();
      return;
    }
    if (e.code === 'KeyM') {
      showSketchMap = !showSketchMap;
      if (sketchToggleBtn) sketchToggleBtn.textContent = showSketchMap ? '隐藏速写山图 (M)' : '显示速写山图 (M)';
      return;
    }
    if (NS.Gameplay && NS.Gameplay.isBlockingWorld()) {
      clearAllInputs();
      return;
    }

    const toolMap = { Digit1: 'stick', Digit2: 'bonePin', Digit3: 'axe', Digit4: 'ladder', Digit5: 'tea' };
    if (toolMap[e.code] && NS.Gameplay) { NS.Gameplay.selectTool(toolMap[e.code]); return; }

    // 若按钮/滑块仍持有焦点，按下移动键时自动归还焦点，防空格误触按钮或引出输入法异常
    if (MOVE_KEY_CODES[e.code] && document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    if (MOVE_KEY_CODES[e.code]) {
      e.preventDefault();
      pointerTarget = null;
      movePointerId = null;
    }

    const isImeEvent = !!(e.isComposing || e.key === 'Process' || e.keyCode === 229);
    const resolvedCode = e.code || (e.key ? KEY_LETTER_TO_CODE[String(e.key).toLowerCase()] : '');
    if (resolvedCode) {
      keys[resolvedCode] = true;
      if (isImeEvent && MOVE_KEY_CODES[resolvedCode]) {
        // 中文输入法拦截 keydown 时常丢失 keyup：仅给 IME 拦截键挂 420ms 自动释放保险，绝不永久卡走！
        imeKeyExpiry[resolvedCode] = performance.now() + 420;
      } else {
        delete imeKeyExpiry[resolvedCode];
      }
    }
    if (!e.shiftKey && e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') {
      keys['ShiftLeft'] = false;
      keys['ShiftRight'] = false;
    }

    if (e.code === 'KeyE') {
      e.preventDefault();
      triggerContextInteraction();
    } else if (e.code === 'KeyF') {
      e.preventDefault();
      toggleFreeSled();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (sledRide.active) finishSledRide();
      else if (freeSled.active) stopFreeSled(false);
      else triggerStickTap();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code) {
      keys[e.code] = false;
      delete imeKeyExpiry[e.code];
    }
    if (e.key) {
      const mapped = KEY_LETTER_TO_CODE[String(e.key).toLowerCase()];
      if (mapped) {
        keys[mapped] = false;
        delete imeKeyExpiry[mapped];
      }
    }
    if (!e.shiftKey) {
      keys['ShiftLeft'] = false;
      keys['ShiftRight'] = false;
    }
  });

  window.addEventListener('blur', clearAllInputs);
  window.addEventListener('contextmenu', clearAllInputs);
  window.addEventListener('compositionstart', clearAllInputs);
  window.addEventListener('compositionend', clearAllInputs);

  function getMiniMapRect() {
    if (!showSketchMap) return null;
    if (sketchCollapsed) return { x: 12, y: 12, w: 36, h: 36 };
    const mw = viewW < 680 ? 124 : 158;
    const mh = viewW < 680 ? 96 : 122;
    return { x: 12, y: 12, w: mw, h: mh };
  }

  let harvestPointerId = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (titleMode) return;
    Audio.ensure();
    if (Harvest && Harvest.isActive()) {
      harvestPointerId = e.pointerId;
      const wp = screenToWorld(e.clientX, e.clientY);
      Harvest.handlePointerDown(wp.x, wp.y);
      return;
    }
    if (NS.Gameplay && NS.Gameplay.isBlockingWorld()) return;

    // 点击左上角手绘小地图直接切换展开/收起
    const mr = getMiniMapRect();
    if (mr && e.clientX >= mr.x && e.clientX <= mr.x + mr.w && e.clientY >= mr.y && e.clientY <= mr.y + mr.h) {
      sketchCollapsed = !sketchCollapsed;
      return;
    }

    const wp = screenToWorld(e.clientX, e.clientY);
    if (curScene.driftItems && curScene.driftItems.length > 0) {
      for (let i = 0; i < curScene.driftItems.length; i++) {
        const di = curScene.driftItems[i];
        if (Math.hypot(wp.x - di.x, wp.y - di.y) < 46 && Math.hypot(player.x - di.x, player.y - di.y) < 120) {
          player.facing = (di.x > player.x) ? -1 : 1;
          playerRig.triggerTap();
          catchCreekDriftItem(i);
          return;
        }
      }
    }
    if (currentContextPrompt) {
      const cp = currentContextPrompt;
      if (Math.hypot(wp.x - cp.x, wp.y - cp.y) < 68 || Math.hypot(wp.x - cp.groundX, wp.y - cp.groundY) < 76) {
        triggerContextInteraction();
        return;
      }
    }

    // 移动端触控启用半透明浮动虚拟摇杆（手指不遮挡主角，360° 精准调速）；桌面端保留指针拖走
    if (e.pointerType === 'touch') {
      if (!vJoy.active) {
        vJoy.active = true;
        vJoy.pointerId = e.pointerId;
        vJoy.originX = e.clientX; vJoy.originY = e.clientY;
        vJoy.curX = e.clientX; vJoy.curY = e.clientY;
        vJoy.dx = 0; vJoy.dy = 0; vJoy.mag = 0;
      }
    } else if (movePointerId === null) {
      movePointerId = e.pointerId;
      pointerTarget = wp;
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (Harvest && Harvest.isActive()) {
      if (harvestPointerId === null || e.pointerId === harvestPointerId) {
        const wp = screenToWorld(e.clientX, e.clientY);
        Harvest.handlePointerMove(wp.x, wp.y);
      }
      return;
    }
    if (vJoy.active && e.pointerId === vJoy.pointerId) {
      const rx = e.clientX - vJoy.originX;
      const ry = e.clientY - vJoy.originY;
      const d = Math.hypot(rx, ry);
      const clamped = Math.min(vJoy.maxR, d);
      if (d > 8) {
        vJoy.dx = rx / d; vJoy.dy = ry / d;
        vJoy.mag = Math.min(1, (d - 8) / (vJoy.maxR - 8));
        vJoy.sprinting = d >= vJoy.maxR * 1.24;
        vJoy.curX = vJoy.originX + (rx / d) * clamped;
        vJoy.curY = vJoy.originY + (ry / d) * clamped;
      } else {
        vJoy.dx = 0; vJoy.dy = 0; vJoy.mag = 0; vJoy.sprinting = false;
        vJoy.curX = e.clientX; vJoy.curY = e.clientY;
      }
      return;
    }
    if (movePointerId !== null && e.pointerId === movePointerId) {
      pointerTarget = screenToWorld(e.clientX, e.clientY);
    }
  });
  function endMovePointer(e) {
    if (harvestPointerId !== null && e.pointerId === harvestPointerId) {
      harvestPointerId = null;
      if (Harvest) Harvest.handlePointerUp();
    }
    if (vJoy.active && e.pointerId === vJoy.pointerId) {
      vJoy.active = false; vJoy.pointerId = null;
      vJoy.dx = 0; vJoy.dy = 0; vJoy.mag = 0; vJoy.sprinting = false;
    }
    if (movePointerId !== null && e.pointerId === movePointerId) {
      movePointerId = null;
      pointerTarget = null;
    }
  }
  window.addEventListener('pointerup', endMovePointer);
  window.addEventListener('pointercancel', endMovePointer);

  canvas.addEventListener('wheel', (e) => {
    zoom = Math.max(minZoomAllowed, Math.min(1.45, zoom - e.deltaY * 0.0008));
    if (zoomSlider) zoomSlider.value = zoom.toFixed(2);
    const zv = document.getElementById('zoomVal');
    if (zv) zv.textContent = zoom.toFixed(2) + '×';
  }, { passive: true });

  const sunAngleSlider = document.getElementById('sunAngleSlider');
  const sunLenSlider = document.getElementById('sunLenSlider');
  const zoomSlider = document.getElementById('zoomSlider');
  const snowSlider = document.getElementById('snowSlider');
  const windSlider = document.getElementById('windSlider');
  const hudPanel = document.getElementById('hudPanel');
  const gearToggleBtn = document.getElementById('gearToggleBtn');

  function setHudOpen(open) {
    if (!hudPanel || !gearToggleBtn) return;
    hudPanel.classList.toggle('hidden', !open);
    gearToggleBtn.classList.toggle('open', open);
  }
  if (gearToggleBtn) {
    gearToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setHudOpen(hudPanel.classList.contains('hidden'));
    });
  }
  const weatherPill = document.getElementById('weatherPill');
  if (weatherPill) {
    weatherPill.addEventListener('click', (e) => {
      e.stopPropagation();
      setHudOpen(hudPanel.classList.contains('hidden'));
    });
  }
  const autoWeatherOnBtn = document.getElementById('autoWeatherOnBtn');
  const autoWeatherOffBtn = document.getElementById('autoWeatherOffBtn');
  if (autoWeatherOnBtn) {
    autoWeatherOnBtn.addEventListener('click', () => {
      dynClimate.enabled = true;
      dynClimate.holdTimer = Math.min(dynClimate.holdTimer, 18);
      syncAutoWeatherUI();
      requestAutoSave();
    });
  }
  if (autoWeatherOffBtn) {
    autoWeatherOffBtn.addEventListener('click', () => {
      dynClimate.enabled = false;
      syncAutoWeatherUI();
      requestAutoSave();
    });
  }
  const hudToggle = document.getElementById('hudToggle');
  if (hudToggle) {
    hudToggle.addEventListener('click', () => setHudOpen(false));
  }

  function applyMood(name) {
    if (!MOODS[name]) name = 'noon';
    currentMoodName = name;
    currentMood = Object.assign({}, MOODS[name]);
    dynClimate.lastShadowRgbVec = MOODS[name].shadowVec.slice();
    sunAngleDeg = currentMood.sunAngle;
    sunLenFactor = currentMood.sunLen;
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('active', b.dataset.mood === name));
    if (sunAngleSlider) sunAngleSlider.value = sunAngleDeg;
    if (sunLenSlider) sunLenSlider.value = sunLenFactor;
    const sa = document.getElementById('sunAngleVal');
    const sl = document.getElementById('sunLenVal');
    if (sa) sa.textContent = sunAngleDeg + '°';
    if (sl) sl.textContent = sunLenFactor.toFixed(2) + '×';
    Sprites.recolorAllShadows(currentMood.shadowRgb);
  }

  document.querySelectorAll('.mood-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      dynClimate.enabled = false;
      syncAutoWeatherUI();
      document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyMood(btn.dataset.mood);
    });
  });

  document.querySelectorAll('.act-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Audio.ensure();
      const targetId = btn.dataset.act;
      if (targetId !== curScene.def.id && sceneDefs[targetId]) {
        switchScene(targetId, sceneDefs[targetId].defaultSpawn, false, `前往 ${sceneDefs[targetId].name}`);
      }
    });
  });

  if (sunAngleSlider) sunAngleSlider.addEventListener('input', () => { sunAngleDeg = parseFloat(sunAngleSlider.value); document.getElementById('sunAngleVal').textContent = sunAngleDeg + '°'; });
  if (sunLenSlider) sunLenSlider.addEventListener('input', () => { sunLenFactor = parseFloat(sunLenSlider.value); document.getElementById('sunLenVal').textContent = sunLenFactor.toFixed(2) + '×'; });
  if (zoomSlider) zoomSlider.addEventListener('input', () => { zoom = Math.max(minZoomAllowed, parseFloat(zoomSlider.value)); document.getElementById('zoomVal').textContent = zoom.toFixed(2) + '×'; });

  function syncSnowUI() {
    const label = snowDensity < 0.2 ? '无雪' : (snowDensity < 0.95 ? '轻雪' : (snowDensity < 1.55 ? '大雪' : '暴雪'));
    const sv = document.getElementById('snowVal');
    if (sv) sv.textContent = label;
    const tier = snowDensity < 0.2 ? 'clear' : (windLevel > 0.62 ? 'blizzard' : 'light');
    document.querySelectorAll('.weather-btn').forEach(b => b.classList.toggle('active', b.dataset.weather === tier));
  }
  function syncWindUI() {
    const label = windLevel < 0.26 ? '静风' : (windLevel < 0.65 ? '山风' : '强风');
    const wv = document.getElementById('windVal');
    if (wv) wv.textContent = label;
    const tier = windLevel < 0.26 ? 'calm' : (windLevel < 0.65 ? 'breeze' : 'gale');
    document.querySelectorAll('.wind-btn').forEach(b => b.classList.toggle('active', b.dataset.wind === tier));
  }
  if (snowSlider) snowSlider.addEventListener('input', () => {
    Audio.ensure(); dynClimate.enabled = false; syncAutoWeatherUI();
    snowDensity = parseFloat(snowSlider.value);
    syncSnowUI(); updateWeatherPillVisual();
  });
  if (windSlider) windSlider.addEventListener('input', () => {
    Audio.ensure(); dynClimate.enabled = false; syncAutoWeatherUI();
    windLevel = parseFloat(windSlider.value);
    syncWindUI(); syncSnowUI(); updateWeatherPillVisual();
  });
  document.querySelectorAll('.weather-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Audio.ensure();
      dynClimate.enabled = false; syncAutoWeatherUI();
      const p = btn.dataset.weather;
      if (p === 'clear') { snowDensity = 0.0; windLevel = 0.10; }
      else if (p === 'light') { snowDensity = 1.42; windLevel = 0.12; } // 静林鹅毛大雪！
      else { snowDensity = 1.85; windLevel = 0.94; }                     // 白毛风雪！
      if (snowSlider) snowSlider.value = snowDensity.toFixed(2);
      if (windSlider) windSlider.value = windLevel.toFixed(2);
      syncSnowUI(); syncWindUI(); updateWeatherPillVisual();
    });
  });
  document.querySelectorAll('.wind-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Audio.ensure();
      dynClimate.enabled = false; syncAutoWeatherUI();
      const p = btn.dataset.wind;
      windLevel = p === 'calm' ? 0.08 : (p === 'breeze' ? 0.48 : 0.94);
      if (windSlider) windSlider.value = windLevel.toFixed(2);
      syncWindUI(); syncSnowUI(); updateWeatherPillVisual();
    });
  });
  syncSnowUI();
  syncWindUI();

  const sledLightBtn = document.getElementById('sledLightBtn');
  const sledHeavyBtn = document.getElementById('sledHeavyBtn');
  function syncSledHeavyUI(isHeavy) {
    sledHeavy = !!isHeavy;
    if (sledLightBtn) sledLightBtn.classList.toggle('active', !sledHeavy);
    if (sledHeavyBtn) sledHeavyBtn.classList.toggle('active', sledHeavy);
  }
  if (sledLightBtn) sledLightBtn.addEventListener('click', () => { if (NS.Gameplay) NS.Gameplay.setLadderLoaded(false); else syncSledHeavyUI(false); });
  if (sledHeavyBtn) sledHeavyBtn.addEventListener('click', () => { if (NS.Gameplay) NS.Gameplay.setLadderLoaded(true); else syncSledHeavyUI(true); });

  const sketchToggleBtn = document.getElementById('sketchToggleBtn');
  if (sketchToggleBtn) {
    sketchToggleBtn.addEventListener('click', () => {
      showSketchMap = !showSketchMap;
      sketchToggleBtn.textContent = showSketchMap ? '隐藏速写山图 (M)' : '显示速写山图 (M)';
    });
  }

  const galleryModal = document.getElementById('galleryModal');
  const galleryGrid = document.getElementById('galleryGrid');
  let galleryDone = false;
  function openSpriteGallery() {
    if (!galleryModal || !galleryGrid) return;
    if (!galleryDone) {
      const all = Actors.buildActorGalleryPreviews().concat(Sprites.galleryList);
      all.forEach(item => {
        const div = document.createElement('div'); div.className = 'sprite-item';
        const img = document.createElement('img'); img.src = item.canvas.toDataURL('image/png');
        const span = document.createElement('span'); span.textContent = item.name;
        div.appendChild(img); div.appendChild(span); galleryGrid.appendChild(div);
      });
      galleryDone = true;
    }
    setHudOpen(false);
    galleryModal.classList.add('open');
  }
  const openGalleryBtn = document.getElementById('openGalleryBtn');
  if (openGalleryBtn) {
    openGalleryBtn.addEventListener('click', openSpriteGallery);
  }
  const closeGalleryBtn = document.getElementById('closeGalleryBtn');
  if (closeGalleryBtn) closeGalleryBtn.addEventListener('click', () => galleryModal.classList.remove('open'));
  if (galleryModal) galleryModal.addEventListener('click', (e) => { if (e.target === galleryModal) galleryModal.classList.remove('open'); });

  applyMood('noon');
  syncAutoWeatherUI();
  updateWeatherPillVisual();
  curScene.markVisited(player.x, player.y, 205);

  if (NS.Gameplay) {
    NS.Gameplay.init({
      setSledHeavy: (heavy) => syncSledHeavyUI(heavy),
      requestSave: () => requestAutoSave(),
      getSceneExploreStats: () => {
        const curId = curScene ? curScene.def.id : 'valley';
        const curAlt = curScene ? curScene.def.getDisplayAltitudeMeters(player.x, player.y) : 1320;
        return [
          { id: 'valley', shortName: '① 红松谷',   pct: sceneMetaBank.valley.getExplorePct(), isCurrent: curId === 'valley', altMeters: curId === 'valley' ? curAlt : 0 },
          { id: 'lake',   shortName: '② 冰瀑温泉', pct: sceneMetaBank.lake.getExplorePct(),   isCurrent: curId === 'lake',   altMeters: curId === 'lake'   ? curAlt : 0 },
          { id: 'canyon', shortName: '③ 熔岩峡谷', pct: sceneMetaBank.canyon.getExplorePct(), isCurrent: curId === 'canyon', altMeters: curId === 'canyon' ? curAlt : 0 },
          { id: 'summit', shortName: '④ 天池环崖', pct: sceneMetaBank.summit.getExplorePct(), isCurrent: curId === 'summit', altMeters: curId === 'summit' ? curAlt : 0 }
        ];
      },
      getPlayerPos: () => ({ x: player.x, y: player.y }),
      restoreWarmthFull: () => {
        player.warmth = 1.0; player.stamina = 1.0; player.exhausted = false; player.sprintBlend = 0;
        player.stamina = 1.0;
        player.exhausted = false;
        player.staminaRegenDelay = 0;
        for (let k = 0; k < 12; k++) {
          warmthMotes.push({ x: player.x + (Math.random() - 0.5) * 44, y: player.y - 12 - Math.random() * 34, vx: (Math.random() - 0.5) * 20, vy: -28 - Math.random() * 24, age: 0 });
        }
      },
      revealFog: (x, y, r) => curScene.markVisited(x, y, r),
      spawnSonar: (x, y, type) => spawnSonar(x, y, type),
      spawnSnowPuff: (x, y) => snowDigPuffs.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: -38 - Math.random() * 24, age: 0 }),
      stampDogPaw: (x, y, ang) => stampDogPaw(x, y, ang),
      findNearestUnharvestedSpot: (px, py, maxR) => {
        let best = null, bestD = maxR;
        const nf = currentMood.nightFactor || 0;
        const list = curScene.def.treasures;
        for (let i = 0; i < list.length; i++) {
          if (list[i].harvested) continue;
          if (list[i].rainbowOnly && weather.rainbowAlpha < 0.32) continue;
          const d = Math.hypot(px - list[i].x, py - list[i].y);
          if (d < bestD) { bestD = d; best = list[i]; }
        }
        if (Ecology && curScene.ecology) {
          const ecoBest = Ecology.findNearestTarget(curScene.ecology, px, py, bestD, nf);
          if (ecoBest) best = ecoBest;
        }
        return best;
      },
      movePetWithCollisions: (x, y, dx, dy, vx, vy) => {
        const len = Math.hypot(vx, vy) || 1;
        let [nx, ny] = clampToMountainGround(x + dx, y + dy, 185);
        [nx, ny] = resolveBoxCollisions(nx, ny, 13);
        [nx, ny] = resolveCircleCollisions(nx, ny, 12, vx / len, vy / len, 2.0);
        return { x: nx, y: ny };
      },
      onAdvanceDay: (birchStateAfterRest) => {
        Object.values(sceneDefs).forEach(def => {
          def.treasures.forEach(sp => {
            if (sp.kind === 'chaga' && birchStateAfterRest === 'chopped') sp.harvested = true;
            else {
              sp.harvested = false;
              sp.discovered = (sp.kind === 'icefish' || sp.kind === 'honey' || sp.kind === 'sulfur' || sp.id === 'valleyCliffJade' || sp.id === 'lakeThinIceJade' || sp.id === 'summitShoreJade' || sp.id === 'canyonRiftJade');
            }
          });
        });
        syncBirchVisual(birchStateAfterRest);
        if (Ecology) {
          Ecology.extinguishAllCampfires();
          if (curScene) curScene.ecology = Ecology.createSceneEcology(curScene.def);
        }
        player.warmth = 1.0;
        dynClimate.dayClock = 0.04;
        dynClimate.holdTimer = 36;
        if (dynClimate.enabled) applyBlendedDaylight(dynClimate.dayClock);
      }
    });
  }

  // ============================================================
  // 4.5 v1.0 本地自动存档（localStorage）与手绘实景开屏标题界面
  // ============================================================
  function syncBirchVisual(birchState) {
    if (!curScene || curScene.def.id !== 'valley' || !curScene.heroBirchProp) return;
    const vSc = curScene;
    if (birchState === 'chopped') {
      vSc.heroBirchProp.kind = 'prop';
      vSc.heroBirchProp.isTree = false;
      vSc.heroBirchProp.sprite = Sprites.stump;
      vSc.heroBirchProp.scale = 1.02;
      vSc.heroBirchProp.swayAmp = 0;
    } else if (birchState === 'harvested') {
      vSc.heroBirchProp.kind = 'birch';
      vSc.heroBirchProp.isTree = true;
      vSc.heroBirchProp.sprite = Sprites.birches[0];
      vSc.heroBirchProp.scale = 1.06;
      vSc.heroBirchProp.swayAmp = 0.018;
    } else {
      vSc.heroBirchProp.kind = 'birch';
      vSc.heroBirchProp.isTree = true;
      vSc.heroBirchProp.sprite = Sprites.heroBirch;
      vSc.heroBirchProp.scale = 1.06;
      vSc.heroBirchProp.swayAmp = 0.018;
    }
  }

  function buildSavePayload() {
    const scenesData = {};
    Object.keys(sceneDefs).forEach(id => {
      const def = sceneDefs[id];
      const meta = sceneMetaBank[id];
      const trState = {};
      def.treasures.forEach(sp => {
        trState[sp.id] = { d: sp.discovered ? 1 : 0, h: sp.harvested ? 1 : 0 };
      });
      scenesData[id] = {
        visited: NS.Save ? NS.Save.packBits(meta.visited) : '',
        treasures: trState
      };
    });

    return {
      sceneId: curScene.def.id,
      player: { x: Math.round(player.x), y: Math.round(player.y), warmth: Number(player.warmth.toFixed(2)) },
      settings: {
        mood: currentMoodName,
        snowDensity: Number(snowDensity.toFixed(2)),
        windLevel: Number(windLevel.toFixed(2)),
        zoom: Number(zoom.toFixed(2)),
        showSketchMap: !!showSketchMap,
        autoWeather: !!dynClimate.enabled,
        dayClock: Number(dynClimate.dayClock.toFixed(3))
      },
      gameplay: NS.Gameplay ? NS.Gameplay.exportState() : null,
      journal: NS.Journal ? NS.Journal.exportData() : null,
      ecology: Ecology ? Ecology.exportState() : null,
      scenes: scenesData
    };
  }

  function requestAutoSave() {
    if (titleMode || !NS.Save) return;
    NS.Save.save(buildSavePayload());
  }

  function applyLoadedSave(data) {
    if (!data || typeof data !== 'object') return false;

    // 恢复每幕速写探索与宝点状态
    if (data.scenes) {
      Object.keys(sceneDefs).forEach(id => {
        const def = sceneDefs[id];
        const meta = sceneMetaBank[id];
        const savedSc = data.scenes[id];
        if (!savedSc) return;
        if (savedSc.visited) meta.restoreVisited(savedSc.visited);
        if (savedSc.treasures) {
          def.treasures.forEach(sp => {
            const st = savedSc.treasures[sp.id];
            if (st) {
              sp.discovered = !!st.d;
              sp.harvested = !!st.h;
            }
          });
        }
      });
    }

    if (Ecology && data.ecology) Ecology.importState(data.ecology);

    // 挂载存档对应幕并释放旧画布显存
    mountScene(sceneDefs[data.sceneId] ? data.sceneId : 'valley');

    if (data.player && typeof data.player.x === 'number' && typeof data.player.y === 'number') {
      const [px, py] = clampToMountainGround(data.player.x, data.player.y);
      player.x = px; player.y = py;
      if (typeof data.player.warmth === 'number') player.warmth = Math.max(0.25, Math.min(1, data.player.warmth));
    } else {
      player.x = curScene.def.defaultSpawn.x;
      player.y = curScene.def.defaultSpawn.y;
    }
    player.vx = 0; player.vy = 0;
    resetSledBehindPlayer(-62, 16);
    curScene.markVisited(player.x, player.y, 205);
    if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);

    // 恢复画面偏好
    if (data.settings) {
      if (data.settings.mood && MOODS[data.settings.mood]) applyMood(data.settings.mood);
      if (typeof data.settings.snowDensity === 'number') {
        snowDensity = Math.max(0, Math.min(2, data.settings.snowDensity));
        if (snowSlider) snowSlider.value = snowDensity.toFixed(2);
      }
      if (typeof data.settings.windLevel === 'number') {
        windLevel = Math.max(0, Math.min(1, data.settings.windLevel));
        if (windSlider) windSlider.value = windLevel.toFixed(2);
      }
      weather.lakeSnowCover = snowDensity < 0.24 ? 0.0 : (windLevel > 0.72 ? 0.28 : Math.min(0.92, snowDensity * 0.56));
      syncSnowUI(); syncWindUI();
      if (typeof data.settings.zoom === 'number') {
        zoom = Math.max(minZoomAllowed, Math.min(1.45, data.settings.zoom));
        effectiveZoom = zoom;
        if (zoomSlider) zoomSlider.value = zoom.toFixed(2);
        const zv = document.getElementById('zoomVal');
        if (zv) zv.textContent = zoom.toFixed(2) + '×';
      }
      if (typeof data.settings.showSketchMap === 'boolean') {
        showSketchMap = data.settings.showSketchMap;
        if (sketchToggleBtn) sketchToggleBtn.textContent = showSketchMap ? '隐藏速写山图 (M)' : '显示速写山图 (M)';
      }
      if (typeof data.settings.autoWeather === 'boolean') {
        dynClimate.enabled = data.settings.autoWeather;
        syncAutoWeatherUI();
      }
      if (typeof data.settings.dayClock === 'number') {
        dynClimate.dayClock = Math.max(0, Math.min(0.999, data.settings.dayClock));
        if (dynClimate.enabled) applyBlendedDaylight(dynClimate.dayClock);
      }
      updateWeatherPillVisual();
    }

    // 恢复《拾冬手账》与玩法状态（含大黄自动入队）
    if (NS.Journal && data.journal) NS.Journal.importData(data.journal);
    if (NS.Gameplay && data.gameplay) {
      NS.Gameplay.importState(data.gameplay);
      syncBirchVisual(NS.Gameplay.state.birchState);
    }

    document.querySelectorAll('.act-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.act === curScene.def.id);
    });
    cam.x = player.x; cam.y = player.y - 24;
    const cl = clampCamera(cam.x, cam.y);
    cam.x = cl.x; cam.y = cl.y;
    return true;
  }

  function resetAllProgress() {
    if (NS.Save) NS.Save.clear();
    if (Harvest && Harvest.isActive()) Harvest.cancel();
    if (NS.Gameplay) NS.Gameplay.resetState();
    if (Ecology) Ecology.resetAll();

    // 重置三幕宝点与速写图，挂载回红松木屋谷
    Object.keys(sceneDefs).forEach(id => {
      sceneMetaBank[id].resetVisited();
      sceneDefs[id].treasures.forEach(sp => {
        sp.harvested = false;
        sp.discovered = (sp.kind === 'icefish' || sp.kind === 'honey' || sp.kind === 'sulfur' || sp.id === 'valleyCliffJade' || sp.id === 'lakeThinIceJade' || sp.id === 'summitShoreJade' || sp.id === 'canyonRiftJade');
      });
    });
    mountScene('valley');
    curScene.resetTracks();
    if (Ecology && curScene) curScene.ecology = Ecology.createSceneEcology(curScene.def);
    syncBirchVisual('intact');
    player.x = curScene.def.defaultSpawn.x;
    player.y = curScene.def.defaultSpawn.y;
    player.vx = 0; player.vy = 0; player.warmth = 1.0;
    resetSledBehindPlayer(-68, 18);
    curScene.markVisited(player.x, player.y, 205);
    if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);
    document.querySelectorAll('.act-btn').forEach(b => b.classList.toggle('active', b.dataset.act === 'valley'));
    cam.x = player.x; cam.y = player.y - 24;
    const cl = clampCamera(cam.x, cam.y);
    cam.x = cl.x; cam.y = cl.y;
  }

  // 页面切后台或关闭前自动落盘一次
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearAllInputs();
      requestAutoSave();
    }
  });
  window.addEventListener('pagehide', () => requestAutoSave());

  // 调参面板内「重置本地存档」两段点击防误触按钮
  const resetSaveBtn = document.getElementById('resetSaveBtn');
  let resetConfirmTimer = 0;
  if (resetSaveBtn) {
    resetSaveBtn.addEventListener('click', () => {
      if (!resetSaveBtn.classList.contains('confirm')) {
        resetSaveBtn.classList.add('confirm');
        resetSaveBtn.textContent = '再次点击确认清空存档';
        if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
        resetConfirmTimer = setTimeout(() => {
          resetSaveBtn.classList.remove('confirm');
          resetSaveBtn.textContent = '重置本地存档';
        }, 3200);
      } else {
        resetSaveBtn.classList.remove('confirm');
        resetSaveBtn.textContent = '重置本地存档';
        resetAllProgress();
        setHudOpen(false);
        if (NS.Gameplay) NS.Gameplay.showToast('已清空存档，回到红松木屋第 1 日');
      }
    });
  }

  // ============================================================
  // 4.6 v3.5 7.2s 实景雪林过场动画 + 左下角半透明初始化菜单
  // ============================================================
  const titleOverlay = document.getElementById('titleOverlay');
  const titleStartBtn = document.getElementById('titleStartBtn');
  const titleStartTxt = document.getElementById('titleStartTxt');
  const titleSaveMeta = document.getElementById('titleSaveMeta');
  const titleNewBtn = document.getElementById('titleNewBtn');
  const titleNewTxt = document.getElementById('titleNewTxt');
  const titleReplayBtn = document.getElementById('titleReplayBtn');
  const titleGalleryBtn = document.getElementById('titleGalleryBtn');
  const titleSoundBtn = document.getElementById('titleSoundBtn');
  const titleSoundTxt = document.getElementById('titleSoundTxt');
  const titleSoundWaves = document.getElementById('titleSoundWaves');
  const introCaption = document.getElementById('introCaption');
  const introCapMain = document.getElementById('introCapMain');
  const introCapSub = document.getElementById('introCapSub');
  const introSkipBtn = document.getElementById('introSkipBtn');
  const introProgressFill = document.getElementById('introProgressFill');

  const INTRO_CAPTIONS = [
    { t0: 0.65, t1: 3.15, main: '雪落长白 · 炊烟起处', sub: '红松林海，万籁静雪' },
    { t0: 3.60, t1: 5.85, main: '提一盏暖灯 · 踏雪拾冬珍', sub: '循林间微迹，觅山野孤品' }
  ];

  const introCinematic = {
    phase: 'playing', // 'playing' | 'menu' | 'done'
    elapsed: 0,
    duration: 7.2,
    mistAlpha: 1.0,
    activeCapIdx: -1,
    menuRevealed: false
  };

  function getTitleMenuCameraPose() {
    const cp = sceneDefs.valley.cabinPos;
    const isNarrow = viewW < 680;
    const targetZ = Math.max(minZoomAllowed, isNarrow ? 0.86 : 1.02);
    // 桌面端将爷爷红松木屋与主角优雅构图在画面中右偏上，为左下角半透明菜单留出干净雪松留白！
    const baseX = isNarrow ? (cp.x + 36) : (cp.x - 118);
    const baseY = isNarrow ? (cp.y + 92) : (cp.y + 42);
    return { x: baseX, y: baseY, z: targetZ };
  }

  function sampleIntroPose(u) {
    const endPose = getTitleMenuCameraPose();
    const kfs = [
      { t: 0.00, x: 2640, y: 1510, z: Math.max(minZoomAllowed, 0.72) },
      { t: 0.36, x: 2320, y: 1130, z: Math.max(minZoomAllowed, 0.84) },
      { t: 0.70, x: 1850, y: 925,  z: Math.max(minZoomAllowed, 0.96) },
      { t: 1.00, x: endPose.x, y: endPose.y, z: endPose.z }
    ];
    const cu = Math.max(0, Math.min(1, u));
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      if (cu <= b.t || i === kfs.length - 2) {
        const segU = Math.max(0, Math.min(1, (cu - a.t) / Math.max(0.0001, b.t - a.t)));
        // C2 连续五次缓动曲线，全程丝滑无顿挫
        const s = segU * segU * segU * (segU * (segU * 6 - 15) + 10);
        return {
          x: a.x + (b.x - a.x) * s,
          y: a.y + (b.y - a.y) * s,
          z: a.z + (b.z - a.z) * s
        };
      }
    }
    return endPose;
  }

  function syncTitleSoundUI() {
    const muted = !!(Audio && Audio.isMuted && Audio.isMuted());
    if (titleSoundTxt) titleSoundTxt.textContent = muted ? '声效 关' : '声效 开';
    if (titleSoundBtn) titleSoundBtn.classList.toggle('muted', muted);
    if (titleSoundWaves) titleSoundWaves.style.opacity = muted ? '0.18' : '1';
  }

  function startIntroCinematic() {
    introCinematic.phase = 'playing';
    introCinematic.elapsed = 0;
    introCinematic.mistAlpha = 1.0;
    introCinematic.activeCapIdx = -1;
    introCinematic.menuRevealed = false;
    snowDensity = 0.56;
    windLevel = 0.14;
    dynClimate.dayClock = 0.03;
    applyBlendedDaylight(dynClimate.dayClock);
    if (titleOverlay) {
      titleOverlay.classList.remove('gone', 'fade-out');
      titleOverlay.classList.add('intro-playing');
    }
    if (introCaption) introCaption.classList.remove('visible');
    if (introProgressFill) introProgressFill.style.width = '0%';
    const p0 = sampleIntroPose(0);
    effectiveZoom = p0.z;
    const cl0 = clampCamera(p0.x, p0.y, effectiveZoom);
    cam.x = cl0.x; cam.y = cl0.y;
  }

  function revealTitleMenu() {
    introCinematic.menuRevealed = true;
    introCinematic.activeCapIdx = -1;
    if (introCaption) introCaption.classList.remove('visible');
    if (titleOverlay) titleOverlay.classList.remove('intro-playing');
  }

  function skipIntroCinematic() {
    if (introCinematic.phase !== 'playing') return;
    Audio.ensure();
    introCinematic.phase = 'menu';
    introCinematic.elapsed = introCinematic.duration;
    introCinematic.mistAlpha = 0;
    dynClimate.dayClock = 0.25;
    applyBlendedDaylight(dynClimate.dayClock);
    if (introProgressFill) introProgressFill.style.width = '100%';
    revealTitleMenu();
    if (Audio && Audio.playIntroChime) Audio.playIntroChime();
  }

  function refreshTitleScreen() {
    const sum = NS.Save ? NS.Save.getSummary() : null;
    if (sum) {
      if (titleStartTxt) titleStartTxt.textContent = '继续冬拾';
      if (titleSaveMeta) {
        titleSaveMeta.textContent = `第 ${sum.day} 日 · ${sum.sceneName} · ${sum.unlocked}/${sum.total} 录 · ${sum.coins}文`;
        titleSaveMeta.classList.remove('hidden');
      }
      if (titleNewBtn) titleNewBtn.classList.remove('hidden');
    } else {
      if (titleStartTxt) titleStartTxt.textContent = '推门进山';
      if (titleSaveMeta) titleSaveMeta.classList.add('hidden');
      if (titleNewBtn) titleNewBtn.classList.add('hidden');
    }
    syncTitleSoundUI();
  }
  refreshTitleScreen();
  startIntroCinematic();

  function dismissTitleScreen(loadExisting) {
    Audio.ensure();
    introCinematic.phase = 'done';
    introCinematic.mistAlpha = 0;
    if (introCaption) introCaption.classList.remove('visible');
    if (galleryModal) galleryModal.classList.remove('open');
    if (loadExisting && NS.Save) {
      const saved = NS.Save.load();
      if (saved) applyLoadedSave(saved);
    } else if (!loadExisting) {
      resetAllProgress();
    }
    titleMode = false;
    document.body.classList.remove('in-title');
    if (titleOverlay) {
      titleOverlay.classList.remove('intro-playing');
      titleOverlay.classList.add('fade-out');
      setTimeout(() => { titleOverlay.classList.add('gone'); }, 640);
    }
    if (Audio && Audio.playIntroChime) Audio.playIntroChime();
    requestAutoSave();
  }

  if (introSkipBtn) {
    introSkipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      skipIntroCinematic();
    });
  }
  if (titleOverlay) {
    titleOverlay.addEventListener('click', (e) => {
      if (introCinematic.phase === 'playing' && !e.target.closest('#titleMenu')) {
        skipIntroCinematic();
      }
    });
  }
  if (titleStartBtn) {
    titleStartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissTitleScreen(!!(NS.Save && NS.Save.hasSave()));
    });
  }
  if (titleNewBtn) {
    let newConfirm = false;
    let newTimer = 0;
    titleNewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!newConfirm) {
        newConfirm = true;
        titleNewBtn.classList.add('confirm');
        if (titleNewTxt) titleNewTxt.textContent = '再点一次确认重开';
        if (newTimer) clearTimeout(newTimer);
        newTimer = setTimeout(() => {
          newConfirm = false;
          titleNewBtn.classList.remove('confirm');
          if (titleNewTxt) titleNewTxt.textContent = '重新启程';
        }, 3000);
      } else {
        newConfirm = false;
        titleNewBtn.classList.remove('confirm');
        if (titleNewTxt) titleNewTxt.textContent = '重新启程';
        dismissTitleScreen(false);
      }
    });
  }
  if (titleReplayBtn) {
    titleReplayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      Audio.ensure();
      startIntroCinematic();
    });
  }
  if (titleGalleryBtn) {
    titleGalleryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      Audio.ensure();
      openSpriteGallery();
    });
  }
  if (titleSoundBtn) {
    titleSoundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      Audio.ensure();
      if (Audio && Audio.setMuted && Audio.isMuted) {
        const nextMuted = !Audio.isMuted();
        Audio.setMuted(nextMuted);
        syncTitleSoundUI();
        if (!nextMuted && Audio.playIntroChime) Audio.playIntroChime();
      }
    });
  }

  // ============================================================
  // 5. 气候、动态积雪场、树冠砸雪团与避风回暖主更新
  // ============================================================
  function updateClimateAndSnow(dt, t, isSledding) {
    stepDynamicClimate(dt);
    // 强风强度 weather.blizzard 与阵风 weather.gust 严格由独立风力 windLevel 驱动，大雪无风绝不乱刮风！
    const targetBliz = Math.max(0, Math.min(1, windLevel));
    weather.blizzard += (targetBliz - weather.blizzard) * Math.min(1, dt * 2.4);

    weather.gustTimer -= dt;
    if (weather.gustTimer <= 0) {
      if (windLevel < 0.22) { weather.gustTarget = 0; weather.gustTimer = 2.4; }
      else if (weather.gustTarget > 0.10) { weather.gustTarget = 0; weather.gustTimer = 2.4 + Math.random() * 2.8; }
      else { weather.gustTarget = (0.24 + Math.random() * 0.38) * windLevel; weather.gustTimer = 1.8 + Math.random() * 2.2; }
    }
    weather.gust += (weather.gustTarget - weather.gust) * Math.min(1, dt * (weather.gustTarget > weather.gust ? 1.4 : 0.9));
    // 柔和低速推进风浪波前（树冠顺风起伏而非高频抽动！）
    weather.gustWaveX -= (38 + weather.blizzard * 68 + weather.gust * 46) * dt;

    curScene.snowField.update(dt, snowDensity, weather.blizzard, weather.gust);

    // 1) 冻湖浮雪状态演化：晴雪或强干风吹成镜面极滑，静林大雪盖厚浮雪增摩擦！
    let targetLakeSnow;
    if (snowDensity < 0.24) {
      targetLakeSnow = 0.0;
    } else if (weather.blizzard > 0.74) {
      targetLakeSnow = Math.max(0.16, 0.38 - weather.gust * 0.16);
    } else {
      targetLakeSnow = Math.min(0.92, 0.18 + snowDensity * 0.48 * (1 - weather.blizzard * 0.38));
    }
    weather.lakeSnowCover += (targetLakeSnow - weather.lakeSnowCover) * Math.min(1, dt * 0.24);

    // 2) 树冠挂雪大幅提速（3.5×），大雪压弯、晴雪明显消融，挂雪重时回弹更沉！
    const props = curScene.staticProps;
    const snowAccumRate = snowDensity > 0.24
      ? (0.068 * snowDensity)
      : (-0.088 * (1 - snowDensity / 0.24));
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.isTree || p.hasSnowLayers) {
        p.snowLoad = Math.max(0.02, Math.min(1.0, p.snowLoad + snowAccumRate * dt));
      }
      if (p.shakeCooldown > 0) p.shakeCooldown = Math.max(0, p.shakeCooldown - dt);
      if (p.rustleCooldown > 0) p.rustleCooldown = Math.max(0, p.rustleCooldown - dt);
      if (Math.abs(p.bounceOff) > 0.001 || Math.abs(p.bounceVel) > 0.001) {
        const stiff = 104 - p.snowLoad * 26;
        const damp = 8.4 + p.snowLoad * 3.0;
        p.bounceVel += (-p.bounceOff * stiff - p.bounceVel * damp) * dt;
        p.bounceOff += p.bounceVel * dt;
      }
      if (Math.abs(p.rustleOff) > 0.0008 || Math.abs(p.rustleVel) > 0.0008) {
        p.rustleVel += (-p.rustleOff * 135 - p.rustleVel * 10.5) * dt;
        p.rustleOff += p.rustleVel * dt;
      }
    }

    // 鹅毛大雪/阵风时树梢自然积重坠落厚雪团与红松塔的频率显著提升！
    if ((weather.gust > 0.26 || weather.blizzard > 0.38 || snowDensity > 1.05) && fallingClumps.length < 10) {
      weather.clumpDropTimer -= dt;
      if (weather.clumpDropTimer <= 0) {
        weather.clumpDropTimer = (0.38 + Math.random() * 0.65) / (1 + weather.blizzard * 0.65);
        const halfW = (viewW * 0.5) / effectiveZoom + 140, halfH = (viewH * 0.5) / effectiveZoom + 140;
        for (let tries = 0; tries < 8; tries++) {
          const p = props[Math.floor(Math.random() * props.length)];
          if (p && p.isTree && p.snowLoad > 0.46 && Math.abs(p.x - cam.x) < halfW && Math.abs(p.y - cam.y) < halfH) {
            triggerTreeSnowDrop(p, false);
            break;
          }
        }
      }
    }

    for (let i = fallingClumps.length - 1; i >= 0; i--) {
      const cl = fallingClumps[i];
      cl.vy += 520 * dt;
      cl.y += cl.vy * dt;
      cl.x += (cl.landX - cl.x) * Math.min(1, dt * 3.5);
      if (cl.y >= cl.landY) {
        stampSnowCrater(cl.landX, cl.landY, cl.r * 1.25);
        curScene.snowField.depositClump(cl.landX, cl.landY, 0.22);
        if (Math.hypot(cl.landX - player.x, cl.landY - player.y) < 420) {
          Audio.playSnowThump(cl.fromPlayer ? 0.95 : 0.55);
        }
        for (let k = 0; k < 10; k++) {
          snowDigPuffs.push({
            x: cl.landX + (Math.random() - 0.5) * 14, y: cl.landY - 2,
            vx: (Math.random() - 0.5) * 95, vy: -35 - Math.random() * 55, age: 0.05
          });
        }
        if (cl.mayDropCone) {
          curScene.droppedItems.push({
            x: cl.landX + (Math.random() - 0.5) * 16,
            y: cl.landY + 4,
            bobPhase: Math.random() * 6.28
          });
        }
        fallingClumps.splice(i, 1);
      }
    }

    // 爷爷木屋 + 谷底地窨子 + 冻湖火山地热暖泉均为避风回暖点！
    const inCabinYard = curScene.def.cabinPos && Math.hypot(player.x - curScene.def.cabinPos.x, player.y - (curScene.def.cabinPos.y + 38)) < 185;
    const inDugout = curScene.def.dugoutPos && Math.hypot(player.x - curScene.def.dugoutPos.x, player.y - (curScene.def.dugoutPos.y + 28)) < 155;
    let inHotSpring = false;
    if (curScene.def.hotSpringTerraces) {
      const ts = curScene.def.hotSpringTerraces;
      for (let i = 0; i < ts.length; i++) {
        if (Math.hypot(player.x - ts[i].x, player.y - ts[i].y) < ts[i].rx + 95) { inHotSpring = true; break; }
      }
    } else if (curScene.def.hotSpring) {
      inHotSpring = Math.hypot(player.x - curScene.def.hotSpring.x, player.y - curScene.def.hotSpring.y) < 205;
    }
    const inAlcove = curScene.def.alcovePos && Math.hypot(player.x - curScene.def.alcovePos.x, player.y - curScene.def.alcovePos.y) < 145;
    const nearFire = (Ecology && curScene.ecology) ? Ecology.isNearLitCampfire(curScene.ecology, player.x, player.y, 175) : null;
    const sheltered = !!(inCabinYard || inDugout || inHotSpring || inAlcove || nearFire);
    player.shelterName = inCabinYard ? '爷爷木屋暖院' : (nearFire ? '野外暖石篝火' : (inHotSpring ? '聚龙火山温泉群' : (inDugout ? '谷底地窨子' : (inAlcove ? '峡谷背风岩穴' : ''))));
    player.shelterRatio += ((sheltered ? 1 : 0) - player.shelterRatio) * Math.min(1, dt * 4.5);

    // 树后 / 建筑 / 巨型火山浮石柱背风侧局部挡风计算（在熔岩峡谷强横风中绕行浮石柱背风面可大幅消风！）
    let localLee = 0;
    if (sheltered) {
      localLee = 1.0;
    } else {
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p.isTree && !p.isPillar && p.kind !== 'cabin' && p.contactRx < 34) continue;
        const dx = p.x - player.x;
        const reachX = p.isPillar ? 162 : 132;
        if (dx < 8 || dx > reachX) continue;
        const dy = Math.abs(p.y - player.y);
        const halfH = p.kind === 'cabin' ? 84 : (p.isPillar ? 68 : 56);
        if (dy < halfH) {
          const k = (1 - dx / reachX) * (1 - dy / halfH) * (p.isPillar ? 1.15 : 1.0);
          if (k > localLee) localLee = k;
        }
      }
      localLee = Math.min(0.92, localLee * 1.25);
    }
    player.leeShelter += (Math.max(player.shelterRatio, localLee) - player.leeShelter) * Math.min(1, dt * 6.0);

    // 聚龙四级五彩温泉白雾 + 68 米长白冰瀑跌水潭氤氲水雾！
    if (curScene.def.hotSpringTerraces && steamPuffs.length < 44 && Math.random() < dt * 16) {
      const ts = curScene.def.hotSpringTerraces;
      const hs = ts[Math.floor(Math.random() * ts.length)];
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.80;
      steamPuffs.push({
        x: hs.x + Math.cos(a) * hs.rx * r,
        y: hs.y + Math.sin(a) * hs.ry * r,
        vx: (Math.random() - 0.5) * 16 - weather.blizzard * 30,
        vy: -20 - Math.random() * 18,
        r: 12 + Math.random() * 15,
        age: 0, life: 1.7 + Math.random() * 1.0
      });
    }
    if (curScene.def.plungePool && steamPuffs.length < 48 && Math.random() < dt * 14) {
      const pp = curScene.def.plungePool;
      steamPuffs.push({
        x: pp.x + (Math.random() - 0.5) * 150,
        y: pp.y - 34 + (Math.random() - 0.5) * 32,
        vx: (Math.random() - 0.5) * 44 - weather.blizzard * 32,
        vy: -24 - Math.random() * 24,
        r: 18 + Math.random() * 18,
        age: 0, life: 1.4 + Math.random() * 0.9
      });
    }
    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const st = steamPuffs[i];
      st.age += dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      if (st.age >= st.life) steamPuffs.splice(i, 1);
    }

    const isSummit = curScene.def.id === 'summit';
    if (sheltered) {
      player.warmth = Math.min(1.0, player.warmth + dt * (inHotSpring ? 0.34 : (inCabinYard ? 0.28 : 0.22)));
      if (player.warmth < 0.96 || weather.blizzard > 0.35) {
        weather.warmMoteTimer -= dt;
        if (weather.warmMoteTimer <= 0) {
          weather.warmMoteTimer = 0.16;
          warmthMotes.push({ x: player.x + (Math.random() - 0.5) * 44, y: player.y - 12 - Math.random() * 34, vx: (Math.random() - 0.5) * 14, vy: -24 - Math.random() * 20, age: 0 });
        }
      }
    } else if (snowDensity < 0.22 && (currentMood.nightFactor || 0) < 0.45) {
      player.warmth = Math.max(0.76, Math.min(1.0, player.warmth + (isSummit ? 0.01 : 0.04) * dt));
    } else {
      const upg = getUpgrades();
      const windChillRelief = 1.0 - player.leeShelter * 0.38;
      const nightChill = (currentMood.nightFactor || 0) * (upg.windLantern ? 0.008 : 0.018);
      const coatFactor = (upg.furCoat ? 0.45 : 1.0) * getJournalBonuses().coldResistMul;
      const drain = (0.005 * snowDensity + (weather.blizzard * 0.036 + weather.gust * 0.020) * windChillRelief + (isSummit ? 0.014 : 0) + nightChill) * coatFactor;
      player.warmth = Math.max(0, player.warmth - drain * dt);
    }

    const isCanyon = curScene.def.id === 'canyon';
    const breezeLvl = (isSummit ? 0.55 : (isCanyon ? 0.42 : 0.14)) + Math.min(0.42, snowDensity * 0.26);
    if (!isSledding) Audio.setSledGlideAudio(false, 0);
    Audio.setWeatherAudio(weather.blizzard, weather.gust, breezeLvl, player.shelterRatio);
    if (Audio.setWaterfallAudio) {
      let wfLvl = 0;
      if (!titleMode && curScene.def.plungePool) {
        const dWf = Math.hypot(player.x - curScene.def.plungePool.x, player.y - curScene.def.plungePool.y);
        wfLvl = Math.max(0, 1 - dWf / 1280);
      } else if (!titleMode && curScene.def.chengchaRiver) {
        const dRv = Math.hypot(player.x - 2620, player.y - 1280);
        wfLvl = Math.max(0, 1 - dRv / 960) * 0.62;
      }
      Audio.setWaterfallAudio(wfLvl);
    }

    const altBoost = isSummit ? 1.38 : 1.0;
    const gustBoost = 1 + weather.blizzard * 1.15 + weather.gust * 1.40;
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const fallSpd = (0.42 + Math.min(1.0, snowDensity * 0.38)) * altBoost;
      const baseDrift = f.vx * (0.22 + weather.blizzard * 0.95);
      const wx = -(weather.blizzard * 145 + weather.gust * 175) * (f.layer ? 1.25 : 0.85);
      f.x += (baseDrift + wx + Math.sin(t * 1.3 + f.wobble) * 14) * dt;
      f.y += (f.vy * fallSpd * (1 + weather.blizzard * 0.28)) * dt;
      if (f.y > viewH + 24) { f.y = -18; f.x = Math.random() * (viewW + 260); }
      if (f.x < -30) { f.x = viewW + 24; f.y = Math.random() * viewH; }
    }
    if (weather.blizzard > 0.06 || weather.gust > 0.22) {
      for (let i = 0; i < driftStreaks.length; i++) {
        const ds = driftStreaks[i];
        ds.x -= ds.speed * gustBoost * dt;
        ds.y += (50 + weather.blizzard * 44) * dt;
        if (ds.x < -ds.len - 40 || ds.y > viewH + 40) { ds.x = viewW + Math.random() * 240; ds.y = Math.random() * (viewH + 120) - 80; }
      }
    }
    for (let i = branchSnowPuffs.length - 1; i >= 0; i--) {
      const bp = branchSnowPuffs[i]; bp.age += dt; bp.x += bp.vx * dt; bp.y += bp.vy * dt; bp.vy += 45 * dt;
      if (bp.age >= bp.life) branchSnowPuffs.splice(i, 1);
    }
    for (let i = warmthMotes.length - 1; i >= 0; i--) {
      const wm = warmthMotes[i]; wm.age += dt * 0.95; wm.x += (wm.vx + Math.sin(t * 4 + i) * 8) * dt; wm.y += wm.vy * dt;
      if (wm.age >= 1) warmthMotes.splice(i, 1);
    }
    for (let i = breathPuffs.length - 1; i >= 0; i--) {
      const b = breathPuffs[i]; b.age += dt * 0.85; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.age >= 1) breathPuffs.splice(i, 1);
    }
    for (let i = snowDigPuffs.length - 1; i >= 0; i--) {
      const p = snowDigPuffs[i]; p.age += dt * 1.8; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
      if (p.age >= 1) snowDigPuffs.splice(i, 1);
    }
    for (let i = sonarRings.length - 1; i >= 0; i--) {
      sonarRings[i].age += dt * 1.15;
      if (sonarRings[i].age >= 1) sonarRings.splice(i, 1);
    }
    // 晴日瀑雾虹桥演化（② 幕晴雪微风时，阳光穿过瀑布水雾折射出七彩虹桥并点亮潭畔虹光玉！）
    const wantRainbow = (curScene.def.id === 'lake' && snowDensity < 0.34 && weather.blizzard < 0.38);
    weather.rainbowAlpha += ((wantRainbow ? 1 : 0) - weather.rainbowAlpha) * Math.min(1, dt * 1.4);
    if (!titleMode && weather.rainbowAlpha > 0.48 && !weather.rainbowToastShown && NS.Gameplay) {
      const rSpot = curScene.def.treasures.find(tr => tr.rainbowOnly && !tr.harvested);
      if (rSpot) {
        weather.rainbowToastShown = true;
        NS.Gameplay.showToast('晴光穿瀑雾，潭畔现虹桥');
      }
    }

    // 观瀑桥顺水漂流山货演化（从天池冲下冰瀑，沿泄流溪漂过观瀑原木桥！）
    if (curScene.def.waterfallOutflowPts && curScene.driftItems) {
      curScene.driftSpawnTimer -= dt;
      if (curScene.driftSpawnTimer <= 0 && curScene.driftItems.length < 3) {
        curScene.driftSpawnTimer = 6.8 + Math.random() * 3.6;
        spawnCreekDriftItem(curScene, 0.03);
      }
      const pts = curScene.def.waterfallOutflowPts;
      for (let i = curScene.driftItems.length - 1; i >= 0; i--) {
        const di = curScene.driftItems[i];
        di.u += di.speedU * dt;
        di.bobPhase += dt * 4.4;
        if (di.u >= 0.96) {
          curScene.driftItems.splice(i, 1);
          continue;
        }
        const pos = sampleCreekPoint(pts, di.u);
        di.x = pos.x + Math.sin(di.bobPhase * 0.65) * di.swayAmp;
        di.y = pos.y;
      }
    }
    for (let i = caughtDriftEffects.length - 1; i >= 0; i--) {
      caughtDriftEffects[i].age += dt;
      if (caughtDriftEffects[i].age >= caughtDriftEffects[i].life) caughtDriftEffects.splice(i, 1);
    }

    smokePuffs.forEach(sp => { sp.age = (sp.age + dt * 0.16) % 1; });
    curScene.def.treasures.forEach(sp => { sp.glintPhase += dt * 3.0; });
    decaySnowTracks(dt, snowDensity, weather.gust);
  }

  function update(dt, t) {
    // 实景 7.2s 开屏雪林过场 + 左下角半透明菜单活态背景
    if (titleMode) {
      updateClimateAndSnow(dt, t, false);
      const windX = -(10 + weather.blizzard * 115 + weather.gust * 120);
      playerRig.update(dt, t, player, { sledHeavy: false, windX, onIce: false, chill: 0 });

      if (introCinematic.phase === 'playing') {
        introCinematic.elapsed = Math.min(introCinematic.duration, introCinematic.elapsed + dt);
        const el = introCinematic.elapsed;
        const u = el / introCinematic.duration;

        // 0.0..1.05s 从柔和冬晨奶白薄雾中缓缓显现长白雪林
        introCinematic.mistAlpha = el < 1.05 ? Math.pow(1 - el / 1.05, 1.6) : 0;

        // 日照从金色冬晨(0.03)轻柔流转至童话晴雪(0.25)
        dynClimate.dayClock = 0.03 + 0.22 * (u * u * (3 - 2 * u));
        applyBlendedDaylight(dynClimate.dayClock);

        // 更新过场进度细条
        if (introProgressFill) introProgressFill.style.width = `${(u * 100).toFixed(1)}%`;

        // 切换两段诗意短字幕
        let wantCap = -1;
        for (let ci = 0; ci < INTRO_CAPTIONS.length; ci++) {
          if (el >= INTRO_CAPTIONS[ci].t0 && el <= INTRO_CAPTIONS[ci].t1) { wantCap = ci; break; }
        }
        if (wantCap !== introCinematic.activeCapIdx) {
          introCinematic.activeCapIdx = wantCap;
          if (introCaption) {
            if (wantCap >= 0) {
              if (introCapMain) introCapMain.textContent = INTRO_CAPTIONS[wantCap].main;
              if (introCapSub) introCapSub.textContent = INTRO_CAPTIONS[wantCap].sub;
              introCaption.classList.add('visible');
            } else {
              introCaption.classList.remove('visible');
            }
          }
        }

        // 在 6.05s 时提前收起画幅边并浮现左下角半透明菜单，与最后 1.15s 镜头落焦无缝衔接！
        if (!introCinematic.menuRevealed && el >= 6.05) {
          revealTitleMenu();
        }

        const pose = sampleIntroPose(u);
        effectiveZoom += (pose.z - effectiveZoom) * Math.min(1, dt * 6.5);
        const cl = clampCamera(pose.x, pose.y, effectiveZoom);
        cam.x += (cl.x - cam.x) * Math.min(1, dt * 6.5);
        cam.y += (cl.y - cam.y) * Math.min(1, dt * 6.5);

        if (el >= introCinematic.duration) {
          introCinematic.phase = 'menu';
          introCinematic.mistAlpha = 0;
          if (!introCinematic.menuRevealed) revealTitleMenu();
        }
      } else {
        // 菜单待机态：实时游戏背景温柔呼吸晃动，木屋与主角始终稳居画面右中，零遮挡！
        introCinematic.mistAlpha = Math.max(0, introCinematic.mistAlpha - dt * 2.5);
        const base = getTitleMenuCameraPose();
        effectiveZoom += (base.z - effectiveZoom) * Math.min(1, dt * 3.8);
        const aimX = base.x + Math.sin(t * 0.24) * 38;
        const aimY = base.y + Math.cos(t * 0.19) * 18;
        const cl = clampCamera(aimX, aimY, effectiveZoom);
        cam.x += (cl.x - cam.x) * Math.min(1, dt * 3.0);
        cam.y += (cl.y - cam.y) * Math.min(1, dt * 3.0);
      }
      return;
    }

    autoSaveTimer += dt;
    if (autoSaveTimer >= 10) {
      autoSaveTimer = 0;
      requestAutoSave();
    }

    if (transition.phase === 'out') {
      transition.alpha = Math.min(1, transition.alpha + dt * 3.2);
      if (transition.alpha >= 1) {
        applySceneSwap();
        transition.phase = 'in';
      }
      return;
    } else if (transition.phase === 'in') {
      transition.alpha = Math.max(0, transition.alpha - dt * 2.8);
      if (transition.alpha <= 0) transition.phase = 'idle';
    }

    if (NS.Gameplay && (NS.Gameplay.state.cabinOpen || (NS.Journal && NS.Journal.isOpen()))) {
      clearAllInputs();
      Audio.setSledGlideAudio(false, 0);
      Audio.setWeatherAudio(weather.blizzard * 0.4, weather.gust * 0.25, 0.1, NS.Gameplay.state.cabinOpen ? 0.92 : 0.68);
      if (Audio.setWaterfallAudio) Audio.setWaterfallAudio(0);
      syncActionButtons(false);
      return;
    }

    // ---- 分支 H：全大地图镜头推近原地实景交互（风雪、树冠微弯、炊烟与伙伴照常鲜活运行！） ----
    if (Harvest && Harvest.isActive()) {
      Harvest.update(dt, t);
      updateClimateAndSnow(dt, t, false);
      const shelterScale = 1.0 - player.shelterRatio * 0.55;
      const windX = -(10 + (curScene.def.id === 'summit' ? 24 : 0) + weather.blizzard * 115 + weather.gust * 120) * shelterScale;
      player.vx *= Math.pow(0.001, dt);
      player.vy *= Math.pow(0.001, dt);
      playerRig.update(dt, t, player, { sledHeavy, windX, onIce: false, chill: 1 - player.warmth });
      if (activePet && typeof activePet.update === 'function') {
        activePet.update(dt, t, player, { windX });
      }
      currentContextPrompt = null;
      syncActionButtons(false);

      const ov = Harvest.getCameraOverride();
      if (ov) {
        const mobileFit = Math.min(1.0, Math.min(viewW, viewH) / 520);
        const goalZoom = Math.max(minZoomAllowed, ov.zoom * (0.86 + 0.14 * mobileFit));
        effectiveZoom += (goalZoom - effectiveZoom) * Math.min(1, dt * 6.5);
        const targetCam = clampCamera(ov.x, ov.y, effectiveZoom);
        cam.x += (targetCam.x - cam.x) * Math.min(1, dt * 7.2);
        cam.y += (targetCam.y - cam.y) * Math.min(1, dt * 7.2);
      }
      return;
    }

    // 平时平滑恢复到玩家设定的正常镜头倍率
    effectiveZoom += (zoom - effectiveZoom) * Math.min(1, dt * 6.5);

    if (sledRide.cooldown > 0) sledRide.cooldown = Math.max(0, sledRide.cooldown - dt);

    if (sledRide.active && sledRide.chute) {
      const ch = sledRide.chute;
      const prevSX = player.x, prevSY = player.y;
      const remain = ch.totalLen - sledRide.dist;
      const maxGlide = sledHeavy ? 540 : 495;
      const targetSpd = (!sledRide.crossToValley && remain < 135) ? Math.max(155, maxGlide * (remain / 135)) : maxGlide;
      sledRide.speed += (targetSpd - sledRide.speed) * Math.min(1, dt * 4.5);
      sledRide.dist += sledRide.speed * dt;

      const pt = Scenes.sampleChuteAtDist(ch, sledRide.dist);
      sledRide.tx = pt.tx; sledRide.ty = pt.ty;
      player.x = pt.x; player.y = pt.y;
      player.vx = pt.tx * sledRide.speed; player.vy = pt.ty * sledRide.speed;
      player.facing = pt.tx > 0 ? -1 : 1; sled.facing = pt.tx > 0 ? 1 : -1;
      sled.x = pt.x; sled.y = pt.y;
      player.snowDepthHere = 0.25;

      const sm = Math.hypot(pt.x - prevSX, pt.y - prevSY);
      if (sm > 4) {
        const snx = -(pt.y - prevSY) / sm, sny = (pt.x - prevSX) / sm;
        stampSledTrack(prevSX + snx * 13, prevSY + sny * 13, pt.x + snx * 13, pt.y + sny * 13, true, 0.85);
        stampSledTrack(prevSX - snx * 13, prevSY - sny * 13, pt.x - snx * 13, pt.y - sny * 13, true, 0.85);
      }

      sledRide.sprayTimer += dt;
      if (sledRide.sprayTimer >= 0.032) {
        sledRide.sprayTimer = 0;
        const nx = -pt.ty, ny = pt.tx;
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -14 : 14;
          snowDigPuffs.push({ x: pt.x - pt.tx * 16 + nx * side, y: pt.y - pt.ty * 16 + ny * side, vx: -pt.tx * 95 + nx * side * 2, vy: -28 - Math.random() * 24, age: 0.1 });
        }
      }

      Audio.setSledGlideAudio(true, sledRide.speed / 480);
      curScene.markVisited(player.x, player.y, 205);
      updateClimateAndSnow(dt, t, true);
      syncActionButtons(false);

      const rideWindX = -player.vx * 0.55 - (20 + snowDensity * 36 + weather.gust * 90);
      playerRig.update(dt, t, player, { sledHeavy, windX: rideWindX, onIce: false, chill: 1 - player.warmth });
      playerRig.stridePhase = 0; playerRig.moveBlend = 0;

      if (sledRide.dist >= ch.totalLen - 2) finishSledRide();

      const lead = clampCamera(player.x + pt.tx * 68, player.y + pt.ty * 46 - 18);
      cam.x += (lead.x - cam.x) * Math.min(1, dt * 7.5);
      cam.y += (lead.y - cam.y) * Math.min(1, dt * 7.5);
      const cn = clampCamera(cam.x, cam.y);
      cam.x = cn.x; cam.y = cn.y;
      return;
    }

    if (freeSled.cooldown > 0) freeSled.cooldown = Math.max(0, freeSled.cooldown - dt);

    // ---- 分支 C：野外篝火围炉推演昼夜（2.1s 实景天空延时流转，无弹窗直达雪夜或清晨！） ----
    if (campfireRest.active) {
      campfireRest.elapsed += dt;
      const u = Math.min(1, campfireRest.elapsed / campfireRest.dur);
      const ease = u * u * (3 - 2 * u);
      dynClimate.dayClock = (campfireRest.startClock + campfireRest.deltaClock * ease) % 1.0;
      applyBlendedDaylight(dynClimate.dayClock);
      updateWeatherPillVisual();
      document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('active', b.dataset.mood === currentMoodName));

      player.warmth = Math.min(1.0, player.warmth + dt * 0.65);
      player.stamina = Math.min(1.0, player.stamina + dt * 0.65);
      player.exhausted = false;
      player.vx = 0; player.vy = 0;
      updateClimateAndSnow(dt, t, false);
      const cfWindX = -14;
      playerRig.update(dt, t, player, { sledHeavy, windX: cfWindX, onIce: false, chill: 0 });
      if (Ecology && curScene.ecology) {
        Ecology.update(curScene.ecology, dt, t, player, getEcologyHooks(), { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern, meltSpeedMul: getJournalBonuses().meltSpeedMul, treasures: curScene.def.treasures });
      }
      const cf = campfireRest.campfire;
      const targetZoomCf = Math.max(minZoomAllowed, Math.min(1.22, zoom * 1.08));
      effectiveZoom += (targetZoomCf - effectiveZoom) * Math.min(1, dt * 3.5);
      const aimX = cf ? (player.x * 0.55 + cf.x * 0.45) : player.x;
      const aimY = (cf ? (player.y * 0.55 + cf.y * 0.45) : player.y) - 42;
      const clCf = clampCamera(aimX, aimY, effectiveZoom);
      cam.x += (clCf.x - cam.x) * Math.min(1, dt * 4.5);
      cam.y += (clCf.y - cam.y) * Math.min(1, dt * 4.5);

      if (u >= 1.0) {
        campfireRest.active = false;
        const finalMood = campfireRest.toNight ? 'night' : 'morning';
        applyMood(finalMood);
        dynClimate.dayClock = campfireRest.toNight ? 0.78 : 0.06;
        player.warmth = 1.0; player.stamina = 1.0;
        if (Audio && Audio.playNightChime) Audio.playNightChime();
        if (NS.Gameplay) {
          NS.Gameplay.showToast(campfireRest.toNight
            ? '夜色已深 · 提灯可寻雪夜荧光秘宝！'
            : '晨光破晓 · 晴雪暖阳照亮长白山！');
        }
        requestAutoSave();
      }
      syncActionButtons(false);
      return;
    }

    // ---- 分支 S：全地图「自由爬犁滑行 & 冻湖冰面漂移」物理循环 ----
    if (freeSled.active) {
      const nowPerfS = performance.now();
      for (const ik in imeKeyExpiry) {
        if (nowPerfS >= imeKeyExpiry[ik]) { keys[ik] = false; delete imeKeyExpiry[ik]; }
      }
      let sxIn = 0, syIn = 0;
      if (keys['KeyW'] || keys['ArrowUp']) syIn -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) syIn += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) sxIn -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) sxIn += 1;
      if (sxIn === 0 && syIn === 0 && vJoy.active && vJoy.mag > 0.06) {
        sxIn = vJoy.dx; syIn = vJoy.dy;
      }
      const hasInput = (sxIn !== 0 || syIn !== 0);
      if (hasInput) {
        const iLen = Math.hypot(sxIn, syIn) || 1;
        sxIn /= iLen; syIn /= iLen;
      }

      const onIceNow = !!(curScene.def.isOnIce && curScene.def.isOnIce(player.x, player.y));
      const hasIron = !!getUpgrades().ironSled;
      const wantBoost = !!(keys['ShiftLeft'] || keys['ShiftRight'] || (vJoy.active && vJoy.sprinting));
      const canBoost = hasInput && wantBoost && !player.exhausted && player.stamina > 0.02;

      let gravX = 0, gravY = 0;
      if (curScene.def.getElevation && !onIceNow) {
        const dH = 22;
        const eL = curScene.def.getElevation(player.x - dH, player.y);
        const eR = curScene.def.getElevation(player.x + dH, player.y);
        const eU = curScene.def.getElevation(player.x, player.y - dH);
        const eD = curScene.def.getElevation(player.x, player.y + dH);
        const gx = (eL - eR) / (dH * 2);
        const gy = (eU - eD) / (dH * 2);
        const gScale = hasIron ? 5400 : 4200;
        gravX = Math.max(-185, Math.min(185, gx * gScale));
        gravY = Math.max(-210, Math.min(255, gy * gScale));
      }

      const snowD = curScene.snowField.sampleDepth(player.x, player.y);
      player.snowDepthHere = onIceNow ? 0 : snowD;
      const boostMul = canBoost ? 1.38 : 1.0;
      const pushAcc = (onIceNow ? 365 : (hasIron ? 445 : 375)) * boostMul * (snowD > 0.65 && !hasIron ? 0.82 : 1.0);
      if (hasInput) {
        freeSled.vx += sxIn * pushAcc * dt;
        freeSled.vy += syIn * pushAcc * dt;
      }
      freeSled.vx += gravX * dt;
      freeSled.vy += gravY * dt;

      const spdPre = Math.hypot(freeSled.vx, freeSled.vy);
      if (spdPre > 1) {
        const fwdDrag = onIceNow ? 0.42 : (hasIron ? 0.86 : 1.18 + Math.max(0, snowD - 0.45) * 0.55);
        const keep = Math.exp(-fwdDrag * dt);
        freeSled.vx *= keep;
        freeSled.vy *= keep;
      }
      const maxFreeSpd = (onIceNow ? (hasIron ? 485 : 405) : (hasIron ? 455 : 375)) * (canBoost ? 1.12 : 1.0);
      const curS = Math.hypot(freeSled.vx, freeSled.vy);
      if (curS > maxFreeSpd) {
        freeSled.vx = (freeSled.vx / curS) * maxFreeSpd;
        freeSled.vy = (freeSled.vy / curS) * maxFreeSpd;
      }
      freeSled.speed = Math.hypot(freeSled.vx, freeSled.vy);

      if (canBoost) {
        player.stamina = Math.max(0, player.stamina - (hasIron ? 0.12 : 0.17) * dt);
        player.staminaRegenDelay = 0.4;
        if (player.stamina <= 0.005) { player.stamina = 0; player.exhausted = true; }
      } else if (player.stamina < 1.0) {
        player.stamina = Math.min(1.0, player.stamina + 0.24 * dt);
        if (player.exhausted && player.stamina >= 0.32) player.exhausted = false;
      }

      const prevSX = player.x, prevSY = player.y;
      const tryX = player.x + freeSled.vx * dt;
      const tryY = player.y + freeSled.vy * dt;
      let [nx, ny] = clampToMountainGround(tryX, tryY);
      const mL = freeSled.speed || 1;
      [nx, ny] = resolveBoxCollisions(nx, ny, 16);
      [nx, ny] = resolveCircleCollisions(nx, ny, 15, freeSled.vx / mL, freeSled.vy / mL, 1.4);
      [nx, ny] = clampToMountainGround(nx, ny);

      const movedDist = Math.hypot(nx - prevSX, ny - prevSY);
      const intendedDist = Math.hypot(tryX - prevSX, tryY - prevSY);
      player.x = nx; player.y = ny;
      sled.x = nx; sled.y = ny;

      if (intendedDist > 2.2 && movedDist < intendedDist * 0.32 && freeSled.speed > 175) {
        stopFreeSled(true);
        return;
      }
      if (intendedDist > 0.5 && movedDist < intendedDist * 0.85) {
        freeSled.vx = ((nx - prevSX) / Math.max(dt, 0.008)) * 0.85;
        freeSled.vy = ((ny - prevSY) / Math.max(dt, 0.008)) * 0.85;
        freeSled.speed = Math.hypot(freeSled.vx, freeSled.vy);
      }

      player.vx = freeSled.vx; player.vy = freeSled.vy;
      if (freeSled.speed > 14) {
        const nextHead = Math.atan2(freeSled.vy, freeSled.vx);
        const turnDelta = Math.atan2(Math.sin(nextHead - freeSled.heading), Math.cos(nextHead - freeSled.heading));
        freeSled.tilt += (Math.max(-0.22, Math.min(0.22, turnDelta * 4.5)) - freeSled.tilt) * Math.min(1, dt * 10);
        freeSled.heading = nextHead;
        if (Math.abs(freeSled.vx) > 12) {
          sled.facing = freeSled.vx >= 0 ? 1 : -1;
          player.facing = freeSled.vx >= 0 ? -1 : 1;
        }
      } else {
        freeSled.tilt *= Math.pow(0.01, dt);
      }

      if (movedDist > 2.5) {
        const snx = -(ny - prevSY) / movedDist, sny = (nx - prevSX) / movedDist;
        stampSledTrack(prevSX + snx * 12, prevSY + sny * 12, nx + snx * 12, ny + sny * 12, sledHeavy || hasIron, Math.max(0.32, snowD));
        stampSledTrack(prevSX - snx * 12, prevSY - sny * 12, nx - snx * 12, ny - sny * 12, sledHeavy || hasIron, Math.max(0.32, snowD));
        sled.prevX = nx; sled.prevY = ny;
      }
      freeSled.sprayTimer += dt;
      if (freeSled.speed > 95 && freeSled.sprayTimer >= 0.036) {
        freeSled.sprayTimer = 0;
        const hx = Math.cos(freeSled.heading), hy = Math.sin(freeSled.heading);
        const lnx = -hy, lny = hx;
        const colIce = onIceNow && weather.lakeSnowCover < 0.4;
        for (let k = 0; k < 2; k++) {
          const sdSide = k === 0 ? -13 : 13;
          snowDigPuffs.push({
            x: nx - hx * 16 + lnx * sdSide, y: ny - hy * 16 + lny * sdSide,
            vx: -hx * (freeSled.speed * 0.24) + lnx * sdSide * (colIce ? 1.6 : 2.2),
            vy: -18 - Math.random() * (colIce ? 14 : 24),
            age: colIce ? 0.26 : 0.12
          });
        }
      }

      if (freeSled.speed > 140) {
        const propsAll = curScene.staticProps;
        for (let i = 0; i < propsAll.length; i++) {
          const p = propsAll[i];
          if (p.rustleCooldown > 0) continue;
          if ((p.isLowPlant || (p.isTree && p.snowLoad > 0.35)) && Math.hypot(nx - p.x, ny - p.y) < 58) {
            p.rustleCooldown = 0.85;
            p.rustleVel += (freeSled.vx >= 0 ? 1 : -1) * 0.9;
            if (p.isTree && p.shakeCooldown <= 0) triggerTreeSnowDrop(p, false);
          }
        }
      }
      for (let i = curScene.droppedItems.length - 1; i >= 0; i--) {
        const di = curScene.droppedItems[i];
        if (Math.hypot(nx - di.x, ny - di.y) < 46) {
          curScene.droppedItems.splice(i, 1);
          Audio.playHarvestSuccess();
          if (NS.Gameplay) NS.Gameplay.addItemsToBag([{ id: 'pine_cone', name: '饱满红松塔', category: 'herb', basePrice: 24, qualityLabel: '飞橇拾获', iconType: 'pinecone' }]);
        }
      }

      if (sledRide.cooldown <= 0 && curScene.def.expressChute && Math.hypot(nx - curScene.def.expressChute.start.x, ny - curScene.def.expressChute.start.y) < 62) {
        freeSled.active = false;
        startSledRide(curScene.def.expressChute, true);
        return;
      }

      Audio.setSledGlideAudio(freeSled.speed > 26, Math.min(1.0, freeSled.speed / 380));
      curScene.markVisited(nx, ny, 200);
      updateClimateAndSnow(dt, t, freeSled.speed > 40);
      const rideWindX = -freeSled.vx * 0.55 - (16 + snowDensity * 32 + weather.gust * 80);
      playerRig.update(dt, t, player, { sledHeavy, windX: rideWindX, onIce: onIceNow, chill: 1 - player.warmth });
      playerRig.stridePhase = 0; playerRig.moveBlend = 0;
      if (activePet && typeof activePet.update === 'function') activePet.update(dt, t, player, { windX: rideWindX });
      if (Ecology && curScene.ecology) {
        Ecology.update(curScene.ecology, dt, t, player, getEcologyHooks(), { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern, meltSpeedMul: getJournalBonuses().meltSpeedMul, treasures: curScene.def.treasures });
      }
      syncActionButtons(false);

      const lead = clampCamera(nx + freeSled.vx * 0.24, ny + freeSled.vy * 0.20 - 16);
      cam.x += (lead.x - cam.x) * Math.min(1, dt * 7.2);
      cam.y += (lead.y - cam.y) * Math.min(1, dt * 7.2);
      const cnS = clampCamera(cam.x, cam.y);
      cam.x = cnS.x; cam.y = cnS.y;
      return;
    }

    // 释放已被中文输入法吞掉 keyup 的过期移动键
    const nowPerf = performance.now();
    for (const ik in imeKeyExpiry) {
      if (nowPerf >= imeKeyExpiry[ik]) {
        keys[ik] = false;
        delete imeKeyExpiry[ik];
      }
    }

    let ix = 0, iy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    let joySpeedMul = 1.0;
    if (ix === 0 && iy === 0 && vJoy.active && vJoy.mag > 0.05) {
      ix = vJoy.dx; iy = vJoy.dy;
      joySpeedMul = 0.38 + 0.62 * vJoy.mag;
    } else if (ix === 0 && iy === 0 && pointerTarget) {
      const dx = pointerTarget.x - player.x, dy = pointerTarget.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 16) { ix = dx / dist; iy = dy / dist; }
    }

    const moving = ix !== 0 || iy !== 0;
    const onIce = !!(curScene.def.isOnIce && curScene.def.isOnIce(player.x, player.y));
    const onTrail = !onIce && curScene.def.distTrail(player.x, player.y) < 52;
    const rawDepth = curScene.snowField.sampleDepth(player.x, player.y);

    // 放开主路积雪封锁：晴雪主路坚实轻快，大雪/白毛风会逐步掩埋主路！冻湖雪深随浮雪覆盖变化！
    let effDepth;
    if (onIce) {
      effDepth = 0.06 + weather.lakeSnowCover * 0.36;
    } else if (onTrail) {
      const trailRelief = Math.max(0.05, 0.28 - weather.blizzard * 0.17 - Math.max(0, snowDensity - 0.85) * 0.09);
      effDepth = Math.max(0.14, rawDepth - trailRelief);
    } else {
      effDepth = rawDepth;
    }
    player.snowDepthHere += (effDepth - player.snowDepthHere) * Math.min(1, dt * 8);

    const hasCrampons = !!(NS.Gameplay && NS.Gameplay.state.upgrades.crampons);
    // 拉开晴雪轻快 (+12%) 与暴雪没膝深雪 (-42%) 的强烈移动手感反差！
    let snowDrag;
    if (player.snowDepthHere < 0.34) {
      snowDrag = 1.0 + (0.34 - player.snowDepthHere) * 0.38;
    } else if (player.snowDepthHere > 0.46) {
      const dragPen = hasCrampons ? 0.46 : 0.78;
      snowDrag = Math.max(0.55, 1.0 - (player.snowDepthHere - 0.46) * dragPen);
    } else {
      snowDrag = 1.0;
    }
    const trailBoost = onTrail ? (1.0 + Math.max(0, 0.07 * (1 - Math.max(0, player.snowDepthHere - 0.34) / 0.46))) : 1.0;

    let slopeFactor = 1.0;
    let climbAmt = 0;
    if (moving) {
      const len = Math.hypot(ix, iy); ix /= len; iy /= len;
      climbAmt = -iy * (curScene.def.id === 'summit' ? 0.85 : 0.65);
      if (climbAmt > 0.05) {
        const pen = (sledHeavy ? 0.32 : 0.18) * (hasCrampons ? 0.60 : 1.0);
        slopeFactor = Math.max(0.62, 1.0 - climbAmt * pen);
      } else if (climbAmt < -0.05) {
        slopeFactor = 1.0 + (-climbAmt) * 0.14;
      }
    }
    player.slopeClimb += (climbAmt - player.slopeClimb) * Math.min(1, dt * 8);

    // 风向实体阻力：风自东向西吹，顶风往东走(ix>0)明显受阻前倾、顺风往西走(ix<0)微带推背，躲树后/屋院立刻避风！
    let venturiMul = 1.0;
    if (curScene.def.venturiZones) {
      const vzs = curScene.def.venturiZones;
      for (let i = 0; i < vzs.length; i++) {
        const vz = vzs[i];
        const d = Math.hypot((player.x - vz.x) / vz.rx, (player.y - vz.y) / vz.ry);
        if (d < 1.0) venturiMul = Math.max(venturiMul, 1.0 + (vz.boost - 1.0) * (1 - d));
      }
    }
    const altWindBoost = (curScene.def.id === 'summit' ? 1.25 : (curScene.def.id === 'canyon' ? 1.22 : (curScene.def.id === 'lake' ? 1.12 : 1.0))) * venturiMul;
    const windForce = Math.min(1.0, (weather.blizzard * 0.78 + weather.gust * 0.52) * altWindBoost) * (1 - player.leeShelter * 0.85);
    let windSpeedMul = 1.0;
    let targetHeadwind = 0;
    if (moving && windForce > 0.05) {
      if (ix > 0) {
        windSpeedMul = 1.0 - ix * windForce * 0.28;
        targetHeadwind = ix * windForce;
      } else if (ix < 0) {
        windSpeedMul = 1.0 + (-ix) * windForce * 0.13;
      }
    }
    player.headwind += (targetHeadwind - player.headwind) * Math.min(1, dt * 7);

    // 按住 Shift（或手机端摇杆推至外圈）加速冲刺，消耗精力条；力竭需缓回至 32% 后才可再冲刺
    const wantSprint = !!(keys['ShiftLeft'] || keys['ShiftRight'] || (vJoy.active && vJoy.sprinting));
    const canSprint = moving && wantSprint && !player.exhausted && player.stamina > 0.005;
    player.sprintBlend += ((canSprint ? 1 : 0) - player.sprintBlend) * Math.min(1, dt * (canSprint ? 9.5 : 8.0));
    const hasIronSled = !!getUpgrades().ironSled;
    const effHeavy = sledHeavy && !hasIronSled;
    const sprintMul = 1.0 + player.sprintBlend * (effHeavy ? 0.36 : 0.48);

    const chillSlow = 1.0 - Math.max(0, (0.55 - player.warmth) / 0.55) * 0.14;
    const baseSpeed = (effHeavy ? 162 : 212) * getJournalBonuses().speedMul * sprintMul * joySpeedMul * snowDrag * trailBoost * slopeFactor * windSpeedMul * chillSlow;

    // 冻湖浮雪摩擦联动：镜面裸冰极滑，鹅毛大雪盖上浮雪后摩擦大增不易打滑！
    const slipLevel = (onIce && !hasCrampons) ? Math.max(0.14, 1.0 - weather.lakeSnowCover * 0.72) : 0;
    const iceSlip = slipLevel > 0.28;
    const accelRate = slipLevel > 0 ? (11 - slipLevel * 8.6) : 11;
    const stopDecay = slipLevel > 0 ? Math.pow(0.0008, 1 - slipLevel * 0.76) : 0.0008;

    if (moving) {
      player.vx += (ix * baseSpeed - player.vx) * Math.min(1, dt * accelRate);
      player.vy += (iy * baseSpeed - player.vy) * Math.min(1, dt * accelRate);
      player.heading = Math.atan2(player.vy, player.vx);
      if (Math.abs(player.vx) > 12) player.facing = player.vx > 0 ? -1 : 1;
    } else {
      player.vx *= Math.pow(stopDecay, dt);
      player.vy *= Math.pow(stopDecay, dt);
      // 镜面冰上遭遇狂风阵风会有轻微顺风推滑感
      if (slipLevel > 0.5 && windForce > 0.35) {
        player.vx -= windForce * slipLevel * 65 * dt;
      } else if (Math.hypot(player.vx, player.vy) < 1.8) {
        player.vx = 0;
        player.vy = 0;
      }
    }

    const prevX = player.x, prevY = player.y;
    let [nx, ny] = clampToMountainGround(player.x + player.vx * dt, player.y + player.vy * dt);
    const mLen = Math.hypot(player.vx, player.vy) || 1;
    const dirX = player.vx / mLen, dirY = player.vy / mLen;
    [nx, ny] = resolveBoxCollisions(nx, ny, 15);
    [nx, ny] = resolveCircleCollisions(nx, ny, 14, dirX, dirY, 1.2);
    [nx, ny] = clampToMountainGround(nx, ny);

    const stepDist = Math.hypot(nx - player.x, ny - player.y);
    player.x = nx; player.y = ny;

    curScene.markVisited(player.x, player.y, 178);

    // 植物擦身动态交互：擦过红果灌木/红松苗/雪岩草丛时触发弹性晃动、震落表面碎雪并显露红果青枝！
    if (stepDist > 0.35) {
      const propsAll = curScene.staticProps;
      const moveSign = Math.abs(player.vx) > 8 ? (player.vx > 0 ? 1 : -1) : (player.facing * -1);
      for (let i = 0; i < propsAll.length; i++) {
        const p = propsAll[i];
        if (p.rustleCooldown > 0) continue;
        if (p.isLowPlant) {
          const d = Math.hypot(player.x - p.x, player.y - p.y);
          if (d < 46) {
            p.rustleCooldown = 0.55;
            p.rustleVel += moveSign * 0.95;
            p.bounceVel += 0.12;
            const shed = Math.min(p.snowLoad, 0.24);
            p.snowLoad = Math.max(0.02, p.snowLoad - shed);
            if (shed > 0.04) {
              const puffCnt = 3 + Math.round(shed * 12);
              for (let k = 0; k < puffCnt; k++) {
                branchSnowPuffs.push({
                  x: p.x + (Math.random() - 0.5) * 34 * p.scale,
                  y: p.y - 16 - Math.random() * 24 * p.scale,
                  vx: moveSign * (24 + Math.random() * 38) + (Math.random() - 0.5) * 28,
                  vy: -22 - Math.random() * 32,
                  r: 2.0 + Math.random() * 2.2,
                  age: 0, life: 0.52 + Math.random() * 0.28
                });
              }
            }
            Audio.playDigBrush(0.62);
          }
        } else if (p.isTree && p.snowLoad > 0.45) {
          const d = Math.hypot(player.x - p.x, player.y - p.y);
          if (d < 52) {
            p.rustleCooldown = 1.25;
            p.rustleVel += moveSign * 0.26;
            const canopyY = p.y - (p.isAlpine ? 88 : 126) * p.scale;
            for (let k = 0; k < 4; k++) {
              branchSnowPuffs.push({
                x: p.x + (Math.random() - 0.5) * 58 * p.scale,
                y: canopyY + (Math.random() - 0.5) * 24,
                vx: (Math.random() - 0.5) * 34 - weather.blizzard * 45,
                vy: 14 + Math.random() * 28,
                r: 2.0 + Math.random() * 2.2,
                age: 0, life: 0.72 + Math.random() * 0.35
              });
            }
          }
        }
      }
    }

    for (let i = curScene.droppedItems.length - 1; i >= 0; i--) {
      const di = curScene.droppedItems[i];
      if (Math.hypot(player.x - di.x, player.y - di.y) < 38) {
        curScene.droppedItems.splice(i, 1);
        Audio.playHarvestSuccess();
        if (NS.Gameplay) {
          NS.Gameplay.addItemsToBag([{ id: 'pine_cone', name: '饱满红松塔', category: 'herb', basePrice: 24, qualityLabel: '枝梢震落', iconType: 'pinecone' }]);
        }
      }
    }

    // 精力条消耗与自然恢复（撞墙停滞不扣精力，深雪/上坡/满载略增耗，暖院/温泉恢复更快）
    const actuallySprinting = canSprint && stepDist > 0.35;
    if (actuallySprinting) {
      const snowPen = 1.0 + Math.max(0, player.snowDepthHere - 0.42) * 0.42;
      const slopePen = 1.0 + Math.max(0, player.slopeClimb) * 0.32;
      const loadPen = sledHeavy ? 1.16 : 1.0;
      player.stamina = Math.max(0, player.stamina - 0.24 * snowPen * slopePen * loadPen * dt);
      player.staminaRegenDelay = 0.45;
      if (player.stamina <= 0.001) {
        player.stamina = 0;
        player.exhausted = true;
        player.staminaRegenDelay = 0.78;
      }
    } else {
      if (player.staminaRegenDelay > 0) {
        player.staminaRegenDelay = Math.max(0, player.staminaRegenDelay - dt);
      } else if (player.stamina < 1.0) {
        const baseRegen = moving ? 0.22 : 0.36;
        const shelterBonus = player.shelterRatio * 0.14;
        const chillFactor = 0.86 + player.warmth * 0.14;
        const coatRegen = (getUpgrades().furCoat ? 1.35 : 1.0) * getJournalBonuses().staminaRegenMul;
        player.stamina = Math.min(1.0, player.stamina + (baseRegen + shelterBonus) * chillFactor * coatRegen * dt);
        if (player.exhausted && player.stamina >= 0.32) {
          player.exhausted = false;
        }
      }
    }

    if (player.stamina < 0.995 || actuallySprinting || player.exhausted) {
      player.staminaFullHold = 0.72;
      player.staminaShowAlpha = Math.min(1, player.staminaShowAlpha + dt * 7.5);
    } else {
      if (player.staminaFullHold > 0) {
        player.staminaFullHold = Math.max(0, player.staminaFullHold - dt);
      } else {
        player.staminaShowAlpha = Math.max(0, player.staminaShowAlpha - dt * 2.8);
      }
    }

    if (stepDist > 0.2) {
      player.walkPhase += stepDist * 0.085;
      player.stepAccum += stepDist;
      const stepStride = (player.snowDepthHere > 0.56 ? 18 : 26) * (1 - player.sprintBlend * 0.12);
      if (player.stepAccum >= stepStride) {
        player.stepAccum = 0;
        player.leftFoot = !player.leftFoot;
        const pnx = -Math.sin(player.heading), pny = Math.cos(player.heading);
        const side = (player.leftFoot ? 1 : -1) * 7.2;
        const fx = player.x + pnx * side, fy = player.y + pny * side;
        stampBootOrTrench(fx, fy, prevX, prevY, player.heading, sledHeavy, player.snowDepthHere, hasCrampons);
        // 精准材质识别：木桥/木阶/栈台/木梯('wood') -> 石阶('stone') -> 冻湖('ice'/'iceCrampons'/'iceSnow') -> 露岩('stone') -> 深雪/粉雪('heavySnow'/'snow')
        let surf = null;
        if (curScene.def.overlookDeck) {
          const dk = curScene.def.overlookDeck;
          if (Math.abs(player.x - dk.x) <= dk.w * 0.5 && Math.abs(player.y - dk.y) <= dk.h * 0.5) surf = 'wood';
        }
        if (!surf && curScene.def.stairFlights) {
          const fls = curScene.def.stairFlights;
          for (let fi = 0; fi < fls.length && !surf; fi++) {
            const fl = fls[fi];
            const hitR = fl.treadW * 0.52 + 8;
            for (let si = 0; si < fl.steps.length; si++) {
              const st = fl.steps[si];
              if (Math.hypot(player.x - st.x, player.y - st.y) < hitR) {
                surf = fl.style === 'stone' ? 'stone' : 'wood';
                break;
              }
            }
          }
        }
        if (!surf && Ecology && curScene.ecology && curScene.ecology.shortcuts) {
          const shs = curScene.ecology.shortcuts;
          for (let si = 0; si < shs.length; si++) {
            const sh = shs[si];
            if (Ecology.isUnlocked(sh.unlockKey) && Math.abs(player.x - sh.x) < 40 && player.y >= sh.topY - 8 && player.y <= sh.botY + 8) {
              surf = 'wood';
              break;
            }
          }
        }
        if (!surf) {
          if (onIce) {
            if (weather.lakeSnowCover > 0.58) surf = 'iceSnow';
            else surf = hasCrampons ? 'iceCrampons' : 'ice';
          } else if (player.snowDepthHere > 0.58 || (sledHeavy && !hasIronSled && !onTrail)) {
            surf = 'heavySnow';
          } else if (onTrail || player.snowDepthHere < 0.32) {
            // 压实雪道 / 晴雪薄雪路面：干爽清脆压雪声（彻底修复误判 'stone' 发出“咚咚咚”怪响！）
            surf = 'crispSnow';
          } else {
            surf = 'snow';
          }
        }
        Audio.playFootstep(surf);

        if (getJournalBonuses().isLegend && warmthMotes.length < 28) {
          warmthMotes.push({ x: playerRig.lanternWorldX + (Math.random() - 0.5) * 14, y: playerRig.lanternWorldY + (Math.random() - 0.5) * 10, vx: -player.vx * 0.08 + (Math.random() - 0.5) * 16, vy: -18 - Math.random() * 16, age: 0 });
        }
        const onBareIce = onIce && weather.lakeSnowCover < 0.38;
        if (!onBareIce && !isPointOnWood(fx, fy) && (player.snowDepthHere > 0.28 || player.sprintBlend > 0.35)) {
          const cnt = (player.snowDepthHere > 0.58 ? 4 : 2) + (player.sprintBlend > 0.4 ? 2 : 0);
          for (let k = 0; k < cnt; k++) {
            snowDigPuffs.push({ x: fx + (Math.random() - 0.5) * 9, y: fy - 2, vx: -player.vx * (0.14 + player.sprintBlend * 0.08) + (Math.random() - 0.5) * 38, vy: -24 - Math.random() * 24 - player.sprintBlend * 12, age: 0.18 });
          }
        }
      }
    }

    const chillNow = 1.0 - player.warmth;
    const fatigueBreath = player.exhausted ? 0.65 : (player.sprintBlend * 0.42 + Math.max(0, 0.35 - player.stamina) * 0.8);
    player.breathTimer += dt;
    if (player.breathTimer > Math.max(0.46, 1.75 - chillNow * 0.8 - fatigueBreath * 0.72)) {
      player.breathTimer = 0;
      breathPuffs.push({
        x: playerRig.mouthWorldX, y: playerRig.mouthWorldY,
        vx: (playerRig.dir === 'side' ? playerRig.sideSign * 18 : -10) - weather.blizzard * 22 - weather.gust * 28,
        vy: -16, size: 1.0 + chillNow * 0.55 + fatigueBreath * 0.35 + weather.blizzard * 0.25, age: 0
      });
    }

    // 爬犁顺滑弧长轨迹跟随 + 硬绳长防拉爆（彻底修复折返积压面包屑导致绳子拉巨长、一卡一卡跳动）
    const ROPE_REST = 74;
    const ROPE_MAX = 112;
    const sdx0 = player.x - sled.x, sdy0 = player.y - sled.y;
    const sDist0 = Math.hypot(sdx0, sdy0);

    if (sDist0 <= ROPE_REST) {
      // 绳子松弛时重置路径为直连双点，彻底清空折返/兜圈残留的旧路径点！
      sledTrailBreadcrumbs.length = 0;
      sledTrailBreadcrumbs.push({ x: sled.x, y: sled.y });
      sledTrailBreadcrumbs.push({ x: player.x, y: player.y });
    } else {
      const lastCr = sledTrailBreadcrumbs[sledTrailBreadcrumbs.length - 1];
      if (!lastCr || Math.hypot(player.x - lastCr.x, player.y - lastCr.y) >= 8) {
        sledTrailBreadcrumbs.push({ x: player.x, y: player.y });
      }
      // 从主角当前位置沿轨迹倒推精确弧长 ROPE_REST，找到爬犁此刻最顺滑的目标点（必在主角走过的无障碍安全路径上！）
      let targetX = player.x - (sdx0 / sDist0) * ROPE_REST;
      let targetY = player.y - (sdy0 / sDist0) * ROPE_REST;
      let acc = 0;
      let prevPx = player.x, prevPy = player.y;
      let cutIdx = 0;
      let foundArc = false;
      for (let i = sledTrailBreadcrumbs.length - 1; i >= 0; i--) {
        const pt = sledTrailBreadcrumbs[i];
        const seg = Math.hypot(prevPx - pt.x, prevPy - pt.y);
        if (acc + seg >= ROPE_REST && seg > 0.001) {
          const remain = ROPE_REST - acc;
          const u = remain / seg;
          targetX = prevPx + (pt.x - prevPx) * u;
          targetY = prevPy + (pt.y - prevPy) * u;
          cutIdx = i;
          foundArc = true;
          break;
        }
        acc += seg;
        prevPx = pt.x;
        prevPy = pt.y;
      }
      // 实时裁剪掉目标点更早之前的冗余历史点（防止数组积压到数百像素外！）
      if (foundArc && cutIdx > 4) {
        sledTrailBreadcrumbs.splice(0, cutIdx - 4);
      } else if (sledTrailBreadcrumbs.length > 28) {
        sledTrailBreadcrumbs.splice(0, sledTrailBreadcrumbs.length - 28);
      }

      // 帧率无关指数平滑牵引（60Hz / 144Hz 均丝滑无顿挫）
      const tdx = targetX - sled.x, tdy = targetY - sled.y;
      const tDist = Math.hypot(tdx, tdy);
      if (tDist > 0.25) {
        const blend = 1 - Math.exp(-14.5 * dt);
        let sx = sled.x + tdx * blend;
        let sy = sled.y + tdy * blend;
        // 爬犁碰撞半径略小于主角 (12px < 14px)，凡主角能穿过的石堆/树缝，爬犁绝不会卡死！
        [sx, sy] = clampToMountainGround(sx, sy);
        [sx, sy] = resolveBoxCollisions(sx, sy, 13);
        [sx, sy] = resolveCircleCollisions(sx, sy, 12, tdx / tDist, tdy / tDist, 2.0);

        // 绝对绳长安全兜底：即使极端窄角刮蹭，也平滑拉向安全弧长目标点，绳长绝不超出 ROPE_MAX！
        const postDist = Math.hypot(player.x - sx, player.y - sy);
        if (postDist > ROPE_MAX) {
          const excess = Math.min(1, (postDist - ROPE_MAX) / 36 + 0.35);
          sx += (targetX - sx) * excess;
          sy += (targetY - sy) * excess;
          [sx, sy] = clampToMountainGround(sx, sy);
        }
        sled.x = sx;
        sled.y = sy;
      }
    }

    const sdx = player.x - sled.x, sdy = player.y - sled.y;
    if (Math.abs(sdx) > 10) sled.facing = sdx > 0 ? 1 : -1;

    const smove = Math.hypot(sled.x - sled.prevX, sled.y - sled.prevY);
    if (smove > 5 && smove < 65) {
      const snx = -(sled.y - sled.prevY) / smove, sny = (sled.x - sled.prevX) / smove;
      const sd = curScene.snowField.sampleDepth(sled.x, sled.y);
      stampSledTrack(sled.prevX + snx * 13, sled.prevY + sny * 13, sled.x + snx * 13, sled.y + sny * 13, sledHeavy, sd);
      stampSledTrack(sled.prevX - snx * 13, sled.prevY - sny * 13, sled.x - snx * 13, sled.y - sny * 13, sledHeavy, sd);
      sled.prevX = sled.x; sled.prevY = sled.y;
    } else if (smove >= 65) {
      sled.prevX = sled.x; sled.prevY = sled.y;
    }

    // 薄冰承重裂纹物理（满载木梯压上薄冰会迅速龟裂，逼迫玩家卸梯轻装或快步通过！）
    if (curScene.def.thinIceZones) {
      const zones = curScene.def.thinIceZones;
      const pSpeed = Math.hypot(player.vx, player.vy);
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (z.crackCd > 0) z.crackCd = Math.max(0, z.crackCd - dt);
        if (z.breakFlash > 0) z.breakFlash = Math.max(0, z.breakFlash - dt * 1.8);

        const pIn = Math.hypot((player.x - z.x) / z.rx, (player.y - z.y) / z.ry) < 0.94;
        const sIn = Math.hypot((sled.x - z.x) / z.rx, (sled.y - z.y) / z.ry) < 0.94;

        if (pIn || sIn) {
          let rate;
          if (sledHeavy) rate = (pIn && sIn) ? 0.92 : 0.68;
          else rate = pSpeed > 90 ? 0.16 : 0.30;
          z.stress = Math.min(1.05, z.stress + rate * dt);

          const minInterval = sledHeavy ? 0.28 : 0.65;
          if (z.stress > 0.18 && z.crackCd <= 0) {
            z.crackCd = Math.max(minInterval, 0.72 - z.stress * 0.44);
            if (Audio.playIceCrack) Audio.playIceCrack(0.35 + z.stress * 0.65);
          }

          if (z.stress >= 1.0) {
            z.stress = 0.28;
            z.breakFlash = 1.0;
            if (Audio.playIceCrack) Audio.playIceCrack(1.0);
            if (Audio.playWaterSplash) Audio.playWaterSplash(1.0);
            for (let k = 0; k < 16; k++) {
              snowDigPuffs.push({
                x: player.x + (Math.random() - 0.5) * 32,
                y: player.y + (Math.random() - 0.5) * 18,
                vx: (Math.random() - 0.5) * 130,
                vy: -45 - Math.random() * 70,
                age: 0.05
              });
            }
            player.x = z.safeX; player.y = z.safeY;
            player.vx = 0; player.vy = 0;
            resetSledBehindPlayer(-48, 12);
            player.warmth = Math.max(0.15, player.warmth - 0.14);
            if (NS.Gameplay) {
              NS.Gameplay.showToast(sledHeavy ? '薄冰承不住木梯重压！先卸梯轻装上湖' : '薄冰开裂！快步绕行实冰');
            }
          }
        } else {
          z.stress = Math.max(0, z.stress - dt * 0.28);
        }
      }
    }

    updateClimateAndSnow(dt, t, false);

    const shelterScale = 1.0 - player.leeShelter * 0.68;
    const windX = -(10 + (curScene.def.id === 'summit' ? 24 : 0) + weather.blizzard * 115 + weather.gust * 120) * shelterScale;
    playerRig.update(dt, t, player, {
      sledHeavy,
      windX,
      onIce: iceSlip,
      chill: chillNow,
      sprint: player.sprintBlend,
      slopeClimb: player.slopeClimb,
      headwind: player.headwind
    });

    if (activePet && typeof activePet.update === 'function') {
      activePet.update(dt, t, player, { windX });
    }
    if (Ecology && curScene.ecology) {
      Ecology.update(curScene.ecology, dt, t, player, getEcologyHooks(), { nightFactor: currentMood.nightFactor || 0, hasWindLantern: !!getUpgrades().windLantern, meltSpeedMul: getJournalBonuses().meltSpeedMul, treasures: curScene.def.treasures });
    }
    // 若天色转明导致天池极光冰径消融，而主角正身处湖心秘礁/冰径上，则柔和安全滑回观景台！
    if (curScene.def.id === 'summit' && curScene.def.auroraBridge && Ecology && Ecology.isAuroraBridgeOpen && !Ecology.isAuroraBridgeOpen()) {
      const rimY = curScene.def.northWallY(player.x) + 18;
      if (player.y < rimY) {
        if (freeSled.active) stopFreeSled(false);
        player.x = 1910; player.y = 1166;
        player.vx = 0; player.vy = 0;
        resetSledBehindPlayer(-64, 14);
        if (playerRig && playerRig.snapToPlayer) playerRig.snapToPlayer(player);
        if (NS.Gameplay) NS.Gameplay.showToast('晨光初现，极光冰径消融，已安全退回天池观景台');
      }
    }
    updateContextInteraction();

    if (curScene.cabinProp && curScene.def.cabinPos) {
      const cp = curScene.def.cabinPos;
      const behind = Math.abs(player.x - cp.x) < 142 && player.y < cp.y - 36 && player.y > cp.y - 220;
      curScene.cabinProp.bodyAlpha += ((behind ? 0.46 : 1.0) - curScene.cabinProp.bodyAlpha) * Math.min(1, dt * 8);
    }
    if (curScene.dugoutProp && curScene.def.dugoutPos) {
      const dp = curScene.def.dugoutPos;
      const behind = Math.abs(player.x - dp.x) < 110 && player.y < dp.y - 26 && player.y > dp.y - 170;
      curScene.dugoutProp.bodyAlpha += ((behind ? 0.48 : 1.0) - curScene.dugoutProp.bodyAlpha) * Math.min(1, dt * 8);
    }
    for (let i = 0; i < curScene.staticProps.length; i++) {
      const p = curScene.staticProps[i];
      if (p.kind === 'birch') {
        const near = (Math.abs(player.x - p.x) < 85 && p.y - player.y > -45 && p.y - player.y < 185) || Math.hypot(player.x - p.x, player.y - p.y) < 118;
        p.canopyAlpha += ((near ? 0.34 : 1.0) - p.canopyAlpha) * Math.min(1, dt * 7);
      } else if (p.foregroundFade) {
        const behind = Math.abs(player.x - p.x) < 92 && p.y - player.y > 6 && p.y - player.y < 235;
        p.bodyAlpha += ((behind ? 0.40 : 1.0) - p.bodyAlpha) * Math.min(1, dt * 8);
      }
    }

    const northLook = curScene.def.id === 'summit' ? 168 : (curScene.def.id === 'canyon' ? 48 : (curScene.def.id === 'lake' ? 56 : 22));
    const desired = clampCamera(player.x, player.y - northLook);
    cam.x += (desired.x - cam.x) * Math.min(1, dt * 6.0);
    cam.y += (desired.y - cam.y) * Math.min(1, dt * 6.0);
    const cn = clampCamera(cam.x, cam.y);
    cam.x = cn.x; cam.y = cn.y;
  }

  // ============================================================
  // 6. 渲染管线（纯手绘无字环境视觉暗示 + 左上角可折叠无字速写山图）
  // ============================================================
  function drawContactAO(x, y, rx, ry) {
    ctx.drawImage(Sprites.contactShadowDisk, x - rx, y - ry, rx * 2, ry * 2);
  }

  function drawObliqueShadow(shadowCanvas, anchorX, anchorY, baseScale, x, y, scale, flip) {
    const shadowVis = Math.max(0.06, 1.0 - weather.blizzard * 0.88);
    const rad = sunAngleDeg * Math.PI / 180;
    const skewX = Math.sin(rad) * 1.18 * (0.62 + 0.38 * sunLenFactor);
    const scaleY = (0.32 + 0.14 * Math.cos(rad)) * sunLenFactor;
    const totalScale = baseScale * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = currentMood.shadowAlpha * shadowVis;
    ctx.transform(1, 0, skewX, scaleY, 0, 0);
    ctx.scale(flip * totalScale, totalScale);
    ctx.drawImage(shadowCanvas, -anchorX, -anchorY);
    ctx.restore();
  }

  function drawSpriteSheared(sp, x, y, scale = 1.0, flip = 1, shear = 0, bounceY = 0, alpha = 1.0) {
    const s = sp.scale * scale;
    ctx.save();
    ctx.translate(x, y);
    if (shear) ctx.transform(1, 0, shear, 1, 0, 0);
    if (bounceY) ctx.scale(1 - bounceY * 0.25, 1 + bounceY * 0.35);
    if (alpha < 0.995) ctx.globalAlpha = alpha;
    ctx.scale(flip * s, s);
    ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY);
    ctx.restore();
  }

  // 左上角极简无字可折叠羊皮纸速写山图（零 Emoji、零长文本、支持三阶崖线）
  function drawSketchMiniMap() {
    const mr = getMiniMapRect();
    if (!mr) return;
    const def = curScene.def;

    ctx.save();
    if (sketchCollapsed) {
      // 折叠态：小巧手绘折纸地图按钮
      ctx.fillStyle = 'rgba(249, 241, 224, 0.84)';
      ctx.strokeStyle = '#584237';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(mr.x, mr.y, mr.w, mr.h, 11); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6c4d3b'; ctx.lineWidth = 2.0; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(mr.x + 9, mr.y + 11); ctx.lineTo(mr.x + 15, mr.y + 9);
      ctx.lineTo(mr.x + 21, mr.y + 12); ctx.lineTo(mr.x + 27, mr.y + 9);
      ctx.lineTo(mr.x + 27, mr.y + 25); ctx.lineTo(mr.x + 21, mr.y + 27);
      ctx.lineTo(mr.x + 15, mr.y + 24); ctx.lineTo(mr.x + 9, mr.y + 26);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#e54236';
      ctx.beginPath(); ctx.arc(mr.x + 18, mr.y + 18, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    const mx = mr.x, my = mr.y, mw = mr.w, mh = mr.h;
    ctx.fillStyle = 'rgba(249, 242, 228, 0.86)';
    ctx.strokeStyle = '#584237';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 12); ctx.fill(); ctx.stroke();

    const gx0 = mx + 8, gy0 = my + 8, gw = mw - 16, gh = mh - 16;
    const cw = gw / curScene.sketchCols, ch = gh / curScene.sketchRows;
    for (let r = 0; r < curScene.sketchRows; r++) {
      for (let c = 0; c < curScene.sketchCols; c++) {
        if (!curScene.visited[r * curScene.sketchCols + c]) continue;
        const wx = ((c + 0.5) / curScene.sketchCols) * def.width;
        const wy = ((r + 0.5) / curScene.sketchRows) * def.height;
        const sd = curScene.snowField.sampleDepth(wx, wy);
        ctx.fillStyle = sd < 0.34 ? 'rgba(92, 102, 120, 0.55)' : (sd > 0.68 ? 'rgba(176, 208, 240, 0.76)' : 'rgba(218, 228, 238, 0.66)');
        ctx.fillRect(gx0 + c * cw, gy0 + r * ch, cw + 0.6, ch + 0.6);
      }
    }

    // 北崖、南崖与第一幕中阶观景崖轮廓线
    ctx.strokeStyle = 'rgba(104, 86, 76, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let x = 0; x <= def.width; x += 100) {
      const px = gx0 + (x / def.width) * gw;
      const py = gy0 + (def.northWallY(x) / def.height) * gh;
      if (x === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let x = 0; x <= def.width; x += 100) {
      const px = gx0 + (x / def.width) * gw;
      const py = gy0 + (def.southCliffY(x) / def.height) * gh;
      if (x === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (def.midCliffSpan && def.midCliffY) {
      const [mx0, mx1] = def.midCliffSpan;
      const br = def.riftBridgeSpan;
      ctx.strokeStyle = br ? 'rgba(46, 56, 76, 0.82)' : 'rgba(84, 70, 64, 0.72)';
      ctx.lineWidth = br ? 2.4 : 1.6;
      ctx.beginPath();
      let pen = false;
      for (let x = mx0; x <= mx1; x += 70) {
        if (br && x > br[0] && x < br[1]) { pen = false; continue; }
        const px = gx0 + (x / def.width) * gw;
        const py = gy0 + (def.midCliffY(x) / def.height) * gh;
        if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      if (br) {
        const bx = gx0 + (((br[0] + br[1]) * 0.5) / def.width) * gw;
        const by = gy0 + ((def.midCliffY((br[0] + br[1]) * 0.5) + 70) / def.height) * gh;
        ctx.fillStyle = '#a87049';
        ctx.fillRect(bx - 3, by - 4, 6, 8);
      }
    }

    // 地标色点（无字）
    const toMap = (x, y) => [gx0 + (x / def.width) * gw, gy0 + (y / def.height) * gh];
    const dot = (pos, color, r) => {
      if (!pos) return;
      const [bx, by] = toMap(pos.x, pos.y);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    };
    if (def.iceCove) {
      const [ix, iy] = toMap(def.iceCove.x, def.iceCove.y);
      ctx.fillStyle = 'rgba(116, 186, 228, 0.72)';
      ctx.beginPath();
      ctx.ellipse(ix, iy, (def.iceCove.rx / def.width) * gw, (def.iceCove.ry / def.height) * gh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (def.frozenLake) {
      const [ix, iy] = toMap(def.frozenLake.x, def.frozenLake.y);
      ctx.fillStyle = 'rgba(112, 186, 232, 0.72)';
      ctx.beginPath();
      ctx.ellipse(ix, iy, (def.frozenLake.rx / def.width) * gw, (def.frozenLake.ry / def.height) * gh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (def.tianchiLake) {
      const [tx, ty] = toMap(def.tianchiLake.x, def.tianchiLake.y);
      ctx.fillStyle = 'rgba(104, 182, 232, 0.82)';
      ctx.beginPath();
      ctx.ellipse(tx, ty, (def.tianchiLake.rx / def.width) * gw, (def.tianchiLake.ry / def.height) * gh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (def.chengchaRiver) {
      ctx.strokeStyle = 'rgba(72, 168, 214, 0.85)'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      def.chengchaRiver.pts.forEach((pt, idx) => {
        const [rx, ry] = toMap(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
      });
      ctx.stroke();
    }
    if (def.waterfall) {
      const [wx1, wy1] = toMap(def.waterfall.x, def.waterfall.topY);
      const [wx2, wy2] = toMap(def.waterfall.x, def.waterfall.baseY + 70);
      ctx.strokeStyle = 'rgba(92, 196, 235, 0.95)'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(wx1, wy1); ctx.lineTo(wx2, wy2); ctx.stroke();
    }
    if (def.hotSpringTerraces) {
      def.hotSpringTerraces.forEach(tp => {
        const [hx, hy] = toMap(tp.x, tp.y);
        ctx.fillStyle = 'rgba(54, 196, 184, 0.90)';
        ctx.beginPath();
        ctx.ellipse(hx, hy, Math.max(3.2, (tp.rx / def.width) * gw), Math.max(2.4, (tp.ry / def.height) * gh), 0, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (def.hotSpring) {
      const [hx, hy] = toMap(def.hotSpring.x, def.hotSpring.y);
      ctx.fillStyle = 'rgba(54, 190, 178, 0.88)';
      ctx.beginPath();
      ctx.ellipse(hx, hy, Math.max(4, (def.hotSpring.rx / def.width) * gw), Math.max(3, (def.hotSpring.ry / def.height) * gh), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    dot(def.cabinPos, '#d97834', 3.8);
    dot(def.dugoutPos, '#e8a848', 3.4);
    (def.honeyTreePositions || (def.honeyTreePos ? [def.honeyTreePos] : [])).forEach(hp => dot(hp, '#f0a638', 3.0));
    dot(def.frozenBoatPos, '#8b583a', 3.4);
    (def.passPortals || (def.passPortal ? [def.passPortal] : [])).forEach(pt => dot(pt, '#3f8a6e', 3.6));
    if (def.expressChute) dot(def.expressChute.start, '#4895cf', 3.4);
    if (def.localChutes) def.localChutes.forEach(c => dot(c.start, '#4895cf', 3.2));

    if (Ecology && curScene.ecology) {
      curScene.ecology.shortcuts.forEach(sc => {
        if (!Ecology.isUnlocked(sc.unlockKey)) return;
        const [sx1, sy1] = toMap(sc.x, sc.topY);
        const [sx2, sy2] = toMap(sc.x, sc.botY);
        ctx.strokeStyle = '#d4683a'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke();
      });
      curScene.ecology.sanctuaries.forEach(s => {
        if (!Ecology.isUnlocked(s.unlockKey)) return;
        dot({ x: s.x, y: s.y }, s.portalTarget ? '#38b6dc' : '#f2c14e', 3.4);
      });
      if (curScene.ecology.campfires) {
        curScene.ecology.campfires.forEach(cf => {
          const lit = Ecology.getCampfireTier && Ecology.getCampfireTier(cf.id) > 0;
          dot({ x: cf.x, y: cf.y }, lit ? '#ff8438' : '#8b8078', lit ? 3.5 : 2.3);
        });
      }
      if (curScene.ecology.stoneLanterns) {
        curScene.ecology.stoneLanterns.forEach(sl => {
          const lit = Ecology.isStoneLanternLit && Ecology.isStoneLanternLit(sl.id);
          dot({ x: sl.x, y: sl.y }, lit ? '#6cf8dc' : '#7b8698', lit ? 3.4 : 2.4);
        });
      }
      if (curScene.def.auroraBridge && Ecology.isAuroraBridgeOpen && Ecology.isAuroraBridgeOpen()) {
        const [ax1, ay1] = toMap(1910, 1135);
        const [ax2, ay2] = toMap(1910, 812);
        ctx.strokeStyle = '#6cf8dc'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.lineTo(ax2, ay2); ctx.stroke();
      }
    }

    // 玩家红点
    const [px, py] = toMap(player.x, player.y);
    ctx.fillStyle = '#e54236';
    ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3; ctx.stroke();

    // 左下角极简四幕海拔纵览指示点（从下至上对应 ①红松谷 → ②冰瀑 → ③峡谷 → ④天池，零文字！）
    const actOrder = ['valley', 'lake', 'canyon', 'summit'];
    const curActIdx = actOrder.indexOf(def.id);
    for (let k = 0; k < 4; k++) {
      const dx = mx + 12;
      const dy = my + mh - 11 - k * 8;
      ctx.fillStyle = k === curActIdx ? '#e54236' : (sceneMetaBank[actOrder[k]].getExplorePct() > 0 ? '#5c8470' : 'rgba(130, 112, 94, 0.42)');
      ctx.beginPath(); ctx.arc(dx, dy, k === curActIdx ? 2.9 : 2.0, 0, Math.PI * 2); ctx.fill();
    }

    // 右上角极小纯数字探索度
    ctx.fillStyle = 'rgba(84, 59, 47, 0.78)';
    ctx.font = '700 9.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${curScene.getExplorePct()}%`, mx + mw - 7, my + 14);
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = currentMood.skyBg;
    ctx.fillRect(0, 0, viewW, viewH);

    // LAYER 0：远山/冰封天池纯净底图
    const bd = curScene.backdropCanvas;
    const panU = Math.max(0, Math.min(1, cam.x / curScene.def.width));
    const maxPanX = Math.max(0, bd.width - viewW);
    const srcX = panU * maxPanX * 0.48;
    const srcW = Math.min(bd.width - srcX, Math.max(viewW, 1280));
    const bgScaleH = Math.max(viewH, 680);
    ctx.drawImage(bd, srcX, 0, srcW, bd.height, 0, 0, viewW, bgScaleH);

    ctx.save();
    const cloudVis = 0.34 * (1 - weather.blizzard * 0.45);
    for (let c = 0; c < 4; c++) {
      const cx = ((t * (7 + c * 2.8) + c * 420) % (viewW + 340)) - 170;
      const cy = 58 + c * 28;
      const rx = 105 + c * 22;
      const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rx);
      cg.addColorStop(0.0, `rgba(255, 253, 248, ${cloudVis.toFixed(3)})`);
      cg.addColorStop(0.55, `rgba(255, 252, 246, ${(cloudVis * 0.45).toFixed(3)})`);
      cg.addColorStop(1.0, 'rgba(255, 252, 246, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, 20 + c * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    const sw = curScene.def.width, sh = curScene.def.height;
    const halfW = (viewW * 0.5) / effectiveZoom, halfH = (viewH * 0.5) / effectiveZoom;
    const visLeft = Math.max(0, Math.floor(cam.x - halfW - 6));
    const visTop = Math.max(0, Math.floor(cam.y - halfH - 6));
    const visRight = Math.min(sw, Math.ceil(cam.x + halfW + 6));
    const visBottom = Math.min(sh, Math.ceil(cam.y + halfH + 6));
    const visW = Math.max(1, visRight - visLeft), visH = Math.max(1, visBottom - visTop);

    const hOv = (Harvest && Harvest.isActive()) ? Harvest.getCameraOverride() : null;
    const shX = hOv ? hOv.shakeX : 0;
    const shY = hOv ? hOv.shakeY : 0;

    ctx.save();
    ctx.translate(viewW * 0.5 + shX, viewH * 0.5 + shY);
    ctx.scale(effectiveZoom, effectiveZoom);
    ctx.translate(-cam.x, -cam.y);

    // LAYER 1~3：地形、动态积雪场、深雪犁痕 + 原地实景交互地面坑/岩窝层
    const terrScale = curScene.terrainCanvas._worldScale || 1.0;
    ctx.drawImage(curScene.terrainCanvas, visLeft * terrScale, visTop * terrScale, visW * terrScale, visH * terrScale, visLeft, visTop, visW, visH);
    curScene.snowField.drawOverlay(ctx, visLeft, visTop, visW, visH);

    // 冻湖 / 冻溪湾浮雪覆盖与晴日镜面反光（下大雪铺浮雪半遮薄冰，晴雪/强风吹净现镜面！）
    const iceBodies = [];
    if (curScene.def.frozenLake) iceBodies.push(curScene.def.frozenLake);
    if (curScene.def.iceCove) iceBodies.push(curScene.def.iceCove);
    for (let bIdx = 0; bIdx < iceBodies.length; bIdx++) {
      const ib = iceBodies[bIdx];
      if (ib.x + ib.rx < visLeft || ib.x - ib.rx > visRight || ib.y + ib.ry < visTop || ib.y - ib.ry > visBottom) continue;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ib.x, ib.y, ib.rx - 3, ib.ry - 3, -0.04, 0, Math.PI * 2);
      ctx.clip();

      if (weather.lakeSnowCover > 0.04) {
        const cov = weather.lakeSnowCover;
        // 柔和的湖面浮雪毯（半透明遮掩暗碧薄冰区，保留边缘微蓝层次）
        const sg = ctx.createRadialGradient(ib.x - ib.rx * 0.15, ib.y - ib.ry * 0.1, ib.ry * 0.15, ib.x, ib.y, ib.rx);
        sg.addColorStop(0.0, `rgba(248, 252, 255, ${(cov * 0.72).toFixed(3)})`);
        sg.addColorStop(0.7, `rgba(242, 249, 255, ${(cov * 0.80).toFixed(3)})`);
        sg.addColorStop(1.0, `rgba(236, 246, 254, ${(cov * 0.86).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.fillRect(ib.x - ib.rx, ib.y - ib.ry, ib.rx * 2, ib.ry * 2);

        // 浮雪风吹波纹条带
        ctx.fillStyle = `rgba(255, 254, 250, ${(cov * 0.34).toFixed(3)})`;
        for (let s = -2; s <= 2; s++) {
          ctx.beginPath();
          ctx.ellipse(ib.x + s * ib.rx * 0.24, ib.y + s * ib.ry * 0.16, ib.rx * 0.32, ib.ry * 0.10, -0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // 晴雪镜面冰反光闪烁（直观暗示极滑！）
        const glint = 0.5 + 0.5 * Math.sin(t * 2.2 + bIdx);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.14 + glint * 0.14).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(ib.x - ib.rx * 0.45, ib.y + ib.ry);
        ctx.lineTo(ib.x + ib.rx * 0.05, ib.y - ib.ry);
        ctx.lineTo(ib.x + ib.rx * 0.22, ib.y - ib.ry);
        ctx.lineTo(ib.x - ib.rx * 0.28, ib.y + ib.ry);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const ts = curScene.trackScale || 1.0;
    ctx.drawImage(curScene.trackCanvas, visLeft * ts, visTop * ts, visW * ts, visH * ts, visLeft, visTop, visW, visH);

    // 冻湖薄冰实时动态承重蛛网裂纹（压力越高裂纹越密越亮！）
    if (curScene.def.thinIceZones) {
      const zones = curScene.def.thinIceZones;
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        const intensity = Math.max(z.stress, z.breakFlash);
        if (intensity < 0.04) continue;
        ctx.save();
        ctx.strokeStyle = z.breakFlash > 0.1
          ? `rgba(255, 250, 220, ${0.5 + 0.5 * z.breakFlash})`
          : `rgba(235, 249, 255, ${0.32 + intensity * 0.65})`;
        ctx.lineWidth = 1.6 + intensity * 2.2;
        const rays = 5 + Math.floor(intensity * 6);
        for (let k = 0; k < rays; k++) {
          const a = (k / rays) * Math.PI * 2 + i * 0.7;
          const r1 = z.rx * (0.28 + intensity * 0.56);
          const r2 = z.ry * (0.28 + intensity * 0.56);
          const mx = z.x + Math.cos(a + 0.14) * r1 * 0.52;
          const my = z.y + Math.sin(a + 0.14) * r2 * 0.52;
          ctx.beginPath();
          ctx.moveTo(z.x, z.y);
          ctx.lineTo(mx, my);
          ctx.lineTo(z.x + Math.cos(a) * r1, z.y + Math.sin(a) * r2);
          ctx.stroke();
        }
        // 环形崩裂圈
        if (intensity > 0.35) {
          ctx.beginPath();
          ctx.ellipse(z.x, z.y, z.rx * intensity * 0.52, z.ry * intensity * 0.52, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 68 米长白冰瀑：精品 2D 手绘 / 像素动画风赛璐璐分层瀑布（波浪剪影 + 双速滚动水块 + 顶部滚水浪唇 + 底部沸腾泡沫云 + 跃动水珠！）
    if (curScene.def.waterfall) {
      const wf = curScene.def.waterfall;
      if (wf.x + 360 > visLeft && wf.x - 360 < visRight && wf.baseY + 300 > visTop && wf.topY - 90 < visBottom) {
        ctx.save();
        const pp = curScene.def.plungePool;
        const topY = wf.topY;
        const botY = pp ? (pp.y - 10) : (wf.baseY - 4);
        const span = Math.max(120, botY - topY);

        // -----------------------------------------------------------------
        // 1) 主瀑布赛璐璐波浪水体剪影（左右边缘随时间动态波动，拒绝僵直梯形灯柱！）
        // -----------------------------------------------------------------
        const traceWavyCascade = (cxTop, cxBot, hwTop, hwBot, y0, y1, waveAmp, phaseOff) => {
          const steps = 16;
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const y = y0 + (y1 - y0) * u;
            const cx = cxTop + (cxBot - cxTop) * u;
            const hw = hwTop + (hwBot - hwTop) * Math.pow(u, 0.85);
            // u=0 时摆幅严格为 0，确保瀑顶左右水缘与上游乘槎河岸 100% 严丝合缝无台阶！
            const ripple = Math.sin(u * 13.5 - t * 7.8 + phaseOff) * waveAmp * Math.pow(u, 0.85);
            const x = cx - hw + ripple;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          for (let i = steps; i >= 0; i--) {
            const u = i / steps;
            const y = y0 + (y1 - y0) * u;
            const cx = cxTop + (cxBot - cxTop) * u;
            const hw = hwTop + (hwBot - hwTop) * Math.pow(u, 0.85);
            const ripple = Math.sin(u * 13.5 - t * 7.8 + phaseOff + 1.8) * waveAmp * Math.pow(u, 0.85);
            ctx.lineTo(cx + hw + ripple, y);
          }
          ctx.closePath();
        };

        // 1A) 远眺「天池一角」微光星闪 + 顺势汇入瀑口的弯曲加速流线（彻底告别僵直横杠！）
        ctx.save();
        ctx.lineCap = 'round';
        const glints = [[-132, 276], [-42, 262], [64, 270], [148, 282]];
        glints.forEach(([ox, gy], gi) => {
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (1.5 + gi * 0.35) + gi * 1.9), 3);
          if (tw < 0.14) return;
          const sz = 2.5 + tw * 4.5;
          const gx = wf.x + ox;
          ctx.strokeStyle = `rgba(255, 253, 245, ${(tw * 0.80 * (1 - weather.blizzard * 0.5)).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(gx - sz, gy); ctx.lineTo(gx + sz, gy);
          ctx.moveTo(gx, gy - sz); ctx.lineTo(gx, gy + sz);
          ctx.stroke();
        });

        // 4 条从天池湖心优雅收束弯向瀑顶浪唇的动态加速水流丝（纵横自然过渡！）
        const inletTracks = [
          { x0: -68, x1: -28, phase: 0.00 },
          { x0: -22, x1: -9,  phase: 0.34 },
          { x0: 24,  x1: 11,  phase: 0.62 },
          { x0: 74,  x1: 30,  phase: 0.18 }
        ];
        inletTracks.forEach((tr, ti) => {
          const u0 = (t * 0.82 + tr.phase) % 1;
          const u1 = Math.min(1, u0 + 0.36);
          const yStart = 308, yEnd = topY + 2;
          const sx = wf.x + tr.x0 + (tr.x1 - tr.x0) * Math.pow(u0, 0.72);
          const sy = yStart + (yEnd - yStart) * u0;
          const ex = wf.x + tr.x0 + (tr.x1 - tr.x0) * Math.pow(u1, 0.72);
          const ey = yStart + (yEnd - yStart) * u1;
          const mx = (sx + ex) * 0.5 + (tr.x0 < 0 ? 4 : -4) * (1 - u0);
          const my = (sy + ey) * 0.5;
          const a = Math.sin(((u0 + u1) * 0.5) * Math.PI) * (ti === 1 || ti === 2 ? 0.68 : 0.50);
          if (a < 0.04) return;
          ctx.strokeStyle = (ti === 1 || ti === 2)
            ? `rgba(238, 252, 255, ${a.toFixed(3)})`
            : `rgba(188, 240, 255, ${a.toFixed(3)})`;
          ctx.lineWidth = (ti === 1 || ti === 2) ? 3.2 : 2.2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
        });
        ctx.restore();

        // 1B) 中央主瀑布水体（顶沿微探至 topY - 4 严密盖住岩口，零暗角缝隙！）
        const wfTopJoin = topY - 4;
        traceWavyCascade(wf.x, wf.x + 2, 46.5, 60, wfTopJoin, botY, 2.8, 0);
        ctx.fillStyle = '#3da6d2';
        ctx.fill();

        // 仅沿瀑布左右水缘轻勾柔细手绘轮廓（从浪唇下方开始，彻底避免顶角生硬接缝）
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 86, 124, 0.34)';
        ctx.lineWidth = 2.0; ctx.lineCap = 'round';
        [-1, 1].forEach((side, si) => {
          ctx.beginPath();
          for (let i = 1; i <= 16; i++) {
            const u = i / 16;
            const y = wfTopJoin + (botY - wfTopJoin) * u;
            const cx = wf.x + 2 * u;
            const hw = 46.5 + 13.5 * Math.pow(u, 0.85);
            const ripple = Math.sin(u * 13.5 - t * 7.8 + (si === 0 ? 0 : 1.8)) * 2.8 * Math.pow(u, 0.85);
            const x = cx + side * hw + ripple;
            if (i === 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
        ctx.restore();

        // 裁剪在主瀑布水体内，绘制经典 2D 像素/手绘双速滚动色带与胶囊水块！
        ctx.save();
        traceWavyCascade(wf.x, wf.x + 2, 46.5, 60, wfTopJoin, botY, 2.8, 0);
        ctx.clip();

        // (i) 中速亮天青垂直主水带（4 条错落宽带，带清晰圆角切口）
        const midBands = [-30, -8, 15, 35];
        midBands.forEach((ox, bi) => {
          const spd = 0.85 + (bi % 2) * 0.16;
          const bw = bi === 1 || bi === 2 ? 17 : 12;
          ctx.fillStyle = bi === 1 || bi === 2 ? '#80dbf7' : '#66ccf0';
          for (let seg = 0; seg < 4; seg++) {
            const u = ((t * spd + seg * 0.25 + bi * 0.17) % 1);
            const segH = 44 + ((seg + bi) % 3) * 18;
            const y = topY - 24 + u * (span + 56);
            const x = wf.x + 2 + ox * (0.94 + u * 0.22);
            ctx.beginPath();
            ctx.roundRect(x - bw * 0.5, y, bw, segH, bw * 0.5);
            ctx.fill();
          }
        });

        // (ii) 高速前景奶油白翻涌泡沫胶囊块（1.45× 速度下坠，瞬间产生强劲瀑布动感！）
        const foamCols = [-34, -18, -2, 14, 30];
        foamCols.forEach((ox, fi) => {
          const spd = 1.28 + (fi % 3) * 0.18;
          const fw = (fi === 1 || fi === 2 || fi === 3) ? 9.5 : 6.5;
          ctx.fillStyle = '#fffef9';
          for (let seg = 0; seg < 5; seg++) {
            const u = ((t * spd + seg * 0.20 + fi * 0.29) % 1);
            const segH = 22 + ((seg * 3 + fi) % 4) * 13;
            const y = topY - 22 + u * (span + 52);
            const x = wf.x + 2 + ox * (0.92 + u * 0.24) + Math.sin(u * 10 + fi) * 1.5;
            ctx.beginPath();
            ctx.roundRect(x - fw * 0.5, y, fw, segH, fw * 0.5);
            ctx.fill();
          }
        });

        // (iii) 穿插下落的清晰小深蓝水隙斑（模拟像素/动画瀑布的透底层次！）
        ctx.fillStyle = 'rgba(34, 114, 158, 0.55)';
        for (let d = 0; d < 6; d++) {
          const u = ((t * 1.05 + d * 0.17) % 1);
          const x = wf.x + 2 + (d % 2 === 0 ? -24 : 22) + Math.sin(d * 3.1) * 10;
          const y = topY + 12 + u * (span - 16);
          ctx.beginPath();
          ctx.roundRect(x - 3, y, 6, 16 + (d % 3) * 6, 3);
          ctx.fill();
        }
        ctx.restore();

        // -----------------------------------------------------------------
        // 2) 瀑顶豁口「翻卷滚水浪唇」（Zelda / Ghibli 标志性的圆润翻涌白沫顶缘！）
        // -----------------------------------------------------------------
        ctx.save();
        const lipPuffs = [
          [-41, 2, 11, 5.5], [-26, 0, 14, 7.2], [-9, -2, 16, 8.2],
          [9, -1.5, 16, 8.0], [26, 0.5, 14, 7.2], [41, 2, 11, 5.5]
        ];
        // 下侧冰青影
        ctx.fillStyle = '#bcebfb';
        lipPuffs.forEach(([ox, oy, rx, ry], pi) => {
          const bob = Math.sin(t * 5.2 + pi * 1.3) * 2.2;
          ctx.beginPath(); ctx.ellipse(wf.x + ox, topY + oy + 4 + bob, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        });
        // 上侧奶油白浪唇
        ctx.fillStyle = '#fffef9';
        lipPuffs.forEach(([ox, oy, rx, ry], pi) => {
          const bob = Math.sin(t * 5.2 + pi * 1.3) * 2.2;
          ctx.beginPath(); ctx.ellipse(wf.x + ox, topY + oy + bob, rx * 0.92, ry * 0.84, 0, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();

        // -----------------------------------------------------------------
        // 3) 跌水潭底「赛璐璐沸腾卡通浪泡云 + 断续手绘波纹弧 + 跃动水珠」
        // -----------------------------------------------------------------
        if (pp) {
          // 3A) 顺应自然多湾潭廓的断续手绘浪纹弧（随不规则潭岸曲线向外荡开，彻底打破正圆水环！）
          ctx.save();
          ctx.lineCap = 'round';
          const sampleFac = curScene.def.samplePlungeBasinFactor || (() => 1.0);
          for (let r = 0; r < 3; r++) {
            const rp = (t * 0.46 + r / 3) % 1;
            const alpha = Math.sin(rp * Math.PI) * (1 - rp * 0.28) * 0.78;
            const rrx = 50 + rp * (pp.rx - 62);
            const rry = 20 + rp * (pp.ry - 28);
            const shapeMix = 0.25 + rp * 0.55; // 越靠近岸边越贴合不规则潭岸形状
            ctx.strokeStyle = `rgba(242, 252, 255, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 2.8 * (1 - rp * 0.42);
            [
              [0.08, 0.32],
              [0.46, 0.70],
              [0.82, 0.98]
            ].forEach(([a0, a1], si) => {
              const rotShift = r * 0.10 + si * 0.02;
              const startA = (a0 + rotShift) * Math.PI;
              const endA = (a1 + rotShift) * Math.PI;
              ctx.beginPath();
              for (let s = 0; s <= 10; s++) {
                const a = startA + (endA - startA) * (s / 10);
                const f = 1.0 + (sampleFac(a) - 1.0) * shapeMix;
                const px = pp.x - 4 + Math.cos(a) * rrx * f;
                const py = pp.y - 5 + Math.sin(a) * rry * f;
                if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
              }
              ctx.stroke();
            });
          }
          ctx.restore();

          // 3B) 主/副瀑落水点沸腾的清晰赛璐璐卡通泡沫云（3 层叠绘：冰青底影 → 洁白蓬松云泡 → 细柔蓝灰边）
          const foamPuffs = [
            // 主瀑沸腾泡沫云团（略向西南涡流舒展，打破左右镜像感）
            [-58, -1, 19, 11, 0.2], [-34, -8, 28, 17, 1.1], [-6, -12, 31, 18, 2.2],
            [22, -10, 27, 16, 3.1], [46, -5, 21, 12, 4.0], [60, -2, 14, 9, 5.1],
            // 前排错落翻涌白沫
            [-36, 6, 21, 10, 2.7], [-4, 7, 25, 11, 0.6], [28, 4, 19, 9.5, 3.8]
          ];
          ctx.save();
          // 外层轻柔水面投影蓝圈
          ctx.fillStyle = '#a8e4fa';
          foamPuffs.forEach(([ox, oy, rx, ry, ph]) => {
            const sc = 1 + Math.sin(t * 5.8 + ph) * 0.11;
            const dy = Math.cos(t * 4.9 + ph) * 2.4;
            ctx.beginPath();
            ctx.ellipse(pp.x + ox, botY + oy + 5 + dy, rx * sc * 1.08, ry * sc * 1.05, 0, 0, Math.PI * 2);
            ctx.fill();
          });
          // 主体饱满奶油白卡通浪泡
          ctx.fillStyle = '#fffef9';
          foamPuffs.forEach(([ox, oy, rx, ry, ph]) => {
            const sc = 1 + Math.sin(t * 5.8 + ph) * 0.11;
            const dy = Math.cos(t * 4.9 + ph) * 2.4;
            ctx.beginPath();
            ctx.ellipse(pp.x + ox, botY + oy + dy, rx * sc, ry * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          });
          // 泡沫云内缘几笔柔和冰蓝阴影弧，增强卡通立体饱满度（零糊喷枪圆！）
          ctx.strokeStyle = 'rgba(72, 146, 192, 0.34)';
          ctx.lineWidth = 1.8; ctx.lineCap = 'round';
          [[-32, 4, 14], [2, 6, 18], [34, 4, 14]].forEach(([ox, oy, rw]) => {
            ctx.beginPath();
            ctx.arc(pp.x + ox, botY + oy, rw, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
          });

          // 3C) 四散飞溅的清晰小水珠（抛物线跃出浪泡云再落回潭面！）
          for (let d = 0; d < 8; d++) {
            const u = (t * (1.35 + (d % 3) * 0.22) + d * 0.37) % 1;
            const dir = (d % 2 === 0 ? 1 : -1) * (0.45 + (d % 4) * 0.25);
            const sx = pp.x + dir * 24 + dir * u * 54;
            const sy = botY - 4 - Math.sin(u * Math.PI) * (24 + (d % 3) * 10) + u * 10;
            const rad = (2.6 + (d % 2) * 1.2) * (1 - u * 0.35);
            ctx.fillStyle = d % 2 === 0 ? '#ffffff' : '#aef0ff';
            ctx.strokeStyle = 'rgba(46, 108, 148, 0.45)';
            ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          ctx.restore();
        }

        // 3) 晴日瀑雾虹桥（晴雪微风时折射七彩水彩长虹，落脚点亮东岸虹光松花玉！）
        if (curScene.def.rainbowSpot && weather.rainbowAlpha > 0.02) {
          const rs = curScene.def.rainbowSpot;
          const ra = weather.rainbowAlpha * (0.85 + 0.15 * Math.sin(t * 1.6));
          const x0 = wf.x - 18, y0 = wf.topY + 135;
          const x1 = rs.x, y1 = rs.y - 6;
          const cx = (x0 + x1) * 0.5 + 24;
          const cy = Math.min(y0, y1) - 118;
          const bands = [
            'rgba(248, 108, 96, 1)',
            'rgba(250, 168, 86, 1)',
            'rgba(252, 226, 104, 1)',
            'rgba(128, 224, 152, 1)',
            'rgba(104, 206, 244, 1)',
            'rgba(146, 156, 244, 1)'
          ];
          ctx.save();
          ctx.lineCap = 'round';
          bands.forEach((col, bi) => {
            const offY = (bi - 2.5) * 5.0;
            const rg = ctx.createLinearGradient(x0, y0, x1, y1);
            rg.addColorStop(0.00, col.replace(', 1)', ', 0)'));
            rg.addColorStop(0.24, col.replace(', 1)', `, ${(0.17 * ra).toFixed(3)})`));
            rg.addColorStop(0.74, col.replace(', 1)', `, ${(0.22 * ra).toFixed(3)})`));
            rg.addColorStop(1.00, col.replace(', 1)', ', 0)'));
            ctx.strokeStyle = rg;
            ctx.lineWidth = 6.2;
            ctx.beginPath();
            ctx.moveTo(x0, y0 + offY * 0.7);
            ctx.quadraticCurveTo(cx, cy + offY, x1, y1 + offY * 0.6);
            ctx.stroke();
          });
          // 虹桥落脚点水润棱光晕
          const spotG = ctx.createRadialGradient(rs.x, rs.y - 4, 4, rs.x, rs.y - 4, 44);
          spotG.addColorStop(0.00, `rgba(255, 248, 210, ${(0.48 * ra).toFixed(3)})`);
          spotG.addColorStop(0.55, `rgba(146, 238, 216, ${(0.24 * ra).toFixed(3)})`);
          spotG.addColorStop(1.00, 'rgba(146, 238, 216, 0)');
          ctx.fillStyle = spotG;
          ctx.beginPath(); ctx.ellipse(rs.x, rs.y - 4, 44, 24, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 观瀑桥顺水漂流山货渲染（随波起伏 + V形水波尾迹 + 捞取范围提示圈）
    if (curScene.driftItems && curScene.driftItems.length > 0) {
      ctx.save();
      for (let i = 0; i < curScene.driftItems.length; i++) {
        const di = curScene.driftItems[i];
        const bob = Math.sin(di.bobPhase) * 2.6;
        const dy = di.y + bob;
        const nearPlayer = !titleMode && Math.hypot(player.x - di.x, player.y - di.y) < 108;

        ctx.strokeStyle = 'rgba(236, 252, 255, 0.72)';
        ctx.lineWidth = 2.0; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(di.x, di.y + 3, 18 + Math.sin(di.bobPhase) * 2.5, 8.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(di.x - 10, di.y - 14); ctx.lineTo(di.x, di.y - 2); ctx.lineTo(di.x + 10, di.y - 14);
        ctx.stroke();

        if (nearPlayer) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
          ctx.strokeStyle = `rgba(255, 224, 128, ${(0.58 + 0.34 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.ellipse(di.x, di.y + 2, 28 + pulse * 4, 15 + pulse * 2, 0, 0, Math.PI * 2); ctx.stroke();
        }

        ctx.save();
        ctx.translate(di.x, dy - 4);
        ctx.rotate(Math.sin(di.bobPhase * 0.7) * 0.16);
        if (di.kind === 'icebox') {
          const bg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
          bg.addColorStop(0.0, 'rgba(182, 244, 255, 0.72)');
          bg.addColorStop(1.0, 'rgba(182, 244, 255, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8ee0fc'; ctx.strokeStyle = '#33658a'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-12, -10, 24, 20, 6); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffe28a';
          ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.fillRect(-8, -7, 6, 4);
        } else if (di.kind === 'jade') {
          const jg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
          jg.addColorStop(0.0, 'rgba(154, 246, 212, 0.62)');
          jg.addColorStop(1.0, 'rgba(154, 246, 212, 0)');
          ctx.fillStyle = jg;
          ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#53a88b'; ctx.strokeStyle = '#263f36'; ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-10, 4); ctx.lineTo(-7, -8); ctx.lineTo(3, -11); ctx.lineTo(11, -3); ctx.lineTo(8, 7); ctx.lineTo(-3, 8);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#a8f0d4';
          ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(2, -8); ctx.lineTo(6, -2); ctx.lineTo(-1, 1); ctx.closePath(); ctx.fill();
        } else if (di.kind === 'wood') {
          ctx.fillStyle = '#f2eadc'; ctx.strokeStyle = '#3b261d'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-14, -6, 28, 12, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#c89664';
          ctx.beginPath(); ctx.ellipse(12, 0, 3.5, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#4a3832'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-2, -2); ctx.moveTo(2, 2); ctx.lineTo(6, 2); ctx.stroke();
        } else {
          drawSpriteSheared(Sprites.pineConeDrop, 0, 8, 0.92, 1, 0, 0, 1.0);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 捞起山货飞入背包的抛物线水花特效
    for (let i = 0; i < caughtDriftEffects.length; i++) {
      const ef = caughtDriftEffects[i];
      const u = ef.age / ef.life;
      const ex = ef.x0 + (player.x - ef.x0) * u;
      const ey = ef.y0 + (player.y - 32 - ef.y0) * u - Math.sin(u * Math.PI) * 58;
      ctx.save();
      ctx.globalAlpha = 1 - u * 0.35;
      ctx.fillStyle = ef.kind === 'jade' ? '#7ce2be' : '#d89b60';
      ctx.strokeStyle = '#3b261d'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(ex, ey, 9 * (1 - u * 0.25), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 聚龙四级五彩阶梯温泉：清晰赛璐璐断续波纹弧 + 泉眼翻涌小浪泡（与冰瀑潭水体风格 100% 统一！）
    if (curScene.def.hotSpringTerraces) {
      const sampleHsFac = curScene.def.sampleHotSpringFactor || (() => 1.0);
      curScene.def.hotSpringTerraces.forEach((hs, idx) => {
        if (hs.x + hs.rx + 40 < visLeft || hs.x - hs.rx - 40 > visRight || hs.y + hs.ry + 40 < visTop || hs.y - hs.ry - 40 > visBottom) return;
        ctx.save();
        ctx.lineCap = 'round';

        // 1) 两层向外扩散的断续手绘白青波纹弧（贴合不规则钙华彩池轮廓）
        for (let r = 0; r < 2; r++) {
          const wp = (t * 0.42 + r * 0.5 + idx * 0.21) % 1;
          const alpha = Math.sin(wp * Math.PI) * (1 - wp * 0.28) * 0.74;
          const rrx = 26 + wp * (hs.rx - 34);
          const rry = 14 + wp * (hs.ry - 20);
          const shapeMix = 0.28 + wp * 0.55;
          ctx.strokeStyle = `rgba(240, 255, 252, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.4 * (1 - wp * 0.38);
          [
            [0.08, 0.34],
            [0.52, 0.78],
            [0.86, 1.04]
          ].forEach(([a0, a1], si) => {
            const rotShift = r * 0.14 + si * 0.04 + idx * 0.2;
            const startA = (a0 + rotShift) * Math.PI;
            const endA = (a1 + rotShift) * Math.PI;
            ctx.beginPath();
            for (let s = 0; s <= 9; s++) {
              const a = startA + (endA - startA) * (s / 9);
              const f = 1.0 + (sampleHsFac(idx, a) - 1.0) * shapeMix;
              const px = hs.x - 4 + Math.cos(a) * rrx * f;
              const py = hs.y - 2 + Math.sin(a) * rry * f;
              if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.stroke();
          });
        }

        // 2) 西北泉眼处缓慢呼吸起伏的清晰卡通温热小浪泡
        const ventX = hs.x - 14, ventY = hs.y - 6;
        const puffs = [
          [-10, 1, 9, 5.2, 0.3],
          [0, -2, 12, 6.8, 1.6],
          [11, 1, 8.5, 4.8, 2.8]
        ];
        ctx.fillStyle = 'rgba(182, 248, 242, 0.72)';
        puffs.forEach(([ox, oy, rx, ry, ph]) => {
          const sc = 1 + Math.sin(t * 4.4 + ph + idx) * 0.12;
          ctx.beginPath();
          ctx.ellipse(ventX + ox, ventY + oy + 2.5, rx * sc * 1.08, ry * sc * 1.05, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#fffef9';
        puffs.forEach(([ox, oy, rx, ry, ph]) => {
          const sc = 1 + Math.sin(t * 4.4 + ph + idx) * 0.12;
          ctx.beginPath();
          ctx.ellipse(ventX + ox, ventY + oy, rx * sc, ry * sc, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      });

      // 3) 第 4 池弯曲融水溪上的轻盈流动亮青/奶油白水花短胶囊（与冰瀑和裂谷同套动效！）
      if (curScene.def.springOutflowPts && curScene.def.springOutflowPts.length >= 2) {
        const sPts = curScene.def.springOutflowPts;
        ctx.save();
        ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const u0 = (t * 0.58 + k / 3) % 1;
          const u1 = Math.min(0.96, u0 + 0.14);
          const p0 = sampleCreekPoint(sPts, u0);
          const p1 = sampleCreekPoint(sPts, u1);
          const a = Math.sin(u0 * Math.PI) * 0.72;
          if (a < 0.05) continue;
          ctx.strokeStyle = `rgba(246, 255, 254, ${a.toFixed(3)})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4) 瀑布溪与温泉溪入冻湖「冲击扇形」实时向外推散的断续弧形波纹（让入湖冲击感真正活起来！）
      if (curScene.def.lakeInflowFans && curScene.def.lakeInflowFans.length > 0) {
        const fans = curScene.def.lakeInflowFans;
        ctx.save();
        ctx.lineCap = 'round';
        for (let fi = 0; fi < fans.length; fi++) {
          const fn = fans[fi];
          if (fn.x + fn.len + 40 < visLeft || fn.x - fn.len - 40 > visRight || fn.y + fn.len + 40 < visTop || fn.y - 60 > visBottom) continue;
          for (let r = 0; r < 2; r++) {
            const u = (t * 0.44 + r * 0.5 + fi * 0.27) % 1;
            const rad = 18 + u * (fn.len * 0.84);
            const alpha = Math.sin(u * Math.PI) * (1 - u * 0.42) * 0.34;
            if (alpha < 0.03) continue;
            const span = fn.spread * (0.28 + u * 0.14);
            ctx.strokeStyle = `rgba(${fn.col}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.65 * (1 - u * 0.40);
            [[-0.82, -0.10], [0.12, 0.82]].forEach(([f0, f1]) => {
              ctx.beginPath();
              for (let s = 0; s <= 8; s++) {
                const ang = fn.dir + (f0 + (f1 - f0) * (s / 8)) * span;
                const px = fn.x + Math.cos(ang) * rad;
                const py = fn.y + Math.sin(ang) * rad * 0.80;
                if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
              }
              ctx.stroke();
            });
          }
        }
        ctx.restore();
      }
    }

    // ③ 幕锦江熔岩大裂谷：清晰赛璐璐双速滚动暗流胶囊水块 + 断续波纹弧（与冰瀑水体风格 100% 统一！）
    if (curScene.def.lavaRift) {
      const rf = curScene.def.lavaRift;
      if (rf.x1 + 60 > visLeft && rf.x0 - 60 < visRight && 1760 > visTop && 1380 < visBottom) {
        ctx.save();
        // 裁剪在裂谷内部，确保滚动胶囊水块不越出左右谷端
        ctx.beginPath();
        for (let x = rf.x0; x <= rf.x1; x += 18) {
          const y = rf.riftY(x) + 28;
          if (x === rf.x0) ctx.moveTo(x, y); else tctx_noop: ctx.lineTo(x, y);
        }
        for (let x = rf.x1; x >= rf.x0; x -= 18) {
          ctx.lineTo(x, rf.riftY(x) + rf.h);
        }
        ctx.closePath();
        ctx.clip();

        const spanX = rf.x1 - rf.x0 + 80;
        const sampleStreamY = (x, yOff) => rf.riftY(x) + rf.h * 0.74 - 2 + yOff + Math.sin(x * 0.015) * 6;

        // 1) 中速亮天青胶囊水带（自东向西平稳奔流）
        [-7, 5].forEach((yOff, bi) => {
          const spd = 88 + bi * 22;
          ctx.fillStyle = bi === 0 ? '#86e0fa' : '#70d2f2';
          for (let k = 0; k < 14; k++) {
            const u = ((t * spd + k * (spanX / 14)) % spanX);
            const cx = rf.x1 + 30 - u;
            if (cx < visLeft - 70 || cx > visRight + 70) continue;
            const cy = sampleStreamY(cx, yOff);
            const cyNext = sampleStreamY(cx - 24, yOff);
            const ang = Math.atan2(cyNext - cy, -24);
            const segW = 36 + ((k + bi) % 3) * 14;
            const segH = bi === 0 ? 8.5 : 6.5;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.roundRect(-segW * 0.5, -segH * 0.5, segW, segH, segH * 0.5);
            ctx.fill();
            ctx.restore();
          }
        });

        // 2) 高速奶油白翻涌泡沫胶囊块（1.45× 速度穿过悬桥下方与暗礁间！）
        [-4, 2, 8].forEach((yOff, fi) => {
          const spd = 136 + fi * 24;
          ctx.fillStyle = '#fffef9';
          for (let k = 0; k < 16; k++) {
            const u = ((t * spd + k * (spanX / 16) + fi * 48) % spanX);
            const cx = rf.x1 + 30 - u;
            if (cx < visLeft - 60 || cx > visRight + 60) continue;
            const cy = sampleStreamY(cx, yOff);
            const cyNext = sampleStreamY(cx - 20, yOff);
            const ang = Math.atan2(cyNext - cy, -20);
            const segW = 18 + ((k * 3 + fi) % 4) * 9;
            const segH = fi === 1 ? 5.2 : 3.8;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.roundRect(-segW * 0.5, -segH * 0.5, segW, segH, segH * 0.5);
            ctx.fill();
            ctx.restore();
          }
        });

        // 3) 暗礁与悬桥下方的清晰手绘白沫浪弧与小水珠
        [1540, 1860, 2100, 2340, 2660].forEach((rx, ri) => {
          if (rx < visLeft - 60 || rx > visRight + 60) return;
          const ry = sampleStreamY(rx, 0);
          const pulse = (t * 0.85 + ri * 0.31) % 1;
          ctx.strokeStyle = `rgba(244, 253, 255, ${(Math.sin(pulse * Math.PI) * 0.78).toFixed(3)})`;
          ctx.lineWidth = 2.0; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(rx - pulse * 14, ry + 2, 16 + pulse * 16, 6 + pulse * 4, 0, 0.12 * Math.PI, 0.92 * Math.PI);
          ctx.stroke();
        });

        ctx.restore();
      }
    }

    // ③ 幕锦江熔岩峡谷：狭管风口流动风丝 + 裂谷寒雾升腾
    if (curScene.def.venturiZones) {
      ctx.save();
      ctx.lineCap = 'round';
      curScene.def.venturiZones.forEach((vz, idx) => {
        if (vz.x + vz.rx < visLeft || vz.x - vz.rx > visRight || vz.y + vz.ry < visTop || vz.y - vz.ry > visBottom) return;
        for (let k = 0; k < 4; k++) {
          const u = ((t * (0.65 + k * 0.12) + k * 0.27 + idx * 0.4) % 1);
          const sx = vz.x + vz.rx * (0.9 - u * 1.8);
          const sy = vz.y + (k - 1.5) * (vz.ry * 0.44) + Math.sin(u * Math.PI * 2 + k) * 14;
          const a = Math.sin(u * Math.PI) * (0.28 + weather.blizzard * 0.28 + weather.gust * 0.24);
          ctx.strokeStyle = `rgba(232, 246, 255, ${a.toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx - 44, sy + 6, sx - 88, sy - 4);
          ctx.stroke();
        }
      });
      ctx.restore();
    }

    // 顶幕长白山天池动态水波光带 + 斜射高原丁达尔暖光束 + 细腻湖面星闪
    if (curScene.def.tianchiLake) {
      const tc = curScene.def.tianchiLake;
      if (tc.y + tc.ry + 120 > visTop && tc.y - tc.ry - 260 < visBottom) {
        ctx.save();
        ctx.lineCap = 'round';
        // 1) 随山风轻缓游移的水波微光（约束在中央天池湖盆内，绝不越过东西高崖！）
        for (let r = 0; r < 16; r++) {
          const v = (r + 0.5) / 16;
          const ry = 635 + v * 355;
          const spanX = 760 * Math.sqrt(Math.max(0.15, 1 - Math.pow((v - 0.5) * 1.45, 2)));
          const drift = Math.sin(t * 0.65 + r * 1.9) * 28;
          const rx = tc.x + Math.sin(r * 2.7) * (spanX * 0.65) + drift;
          const wLen = 26 + v * 48;
          const pulse = 0.5 + 0.5 * Math.sin(t * 1.3 + r * 2.1);
          ctx.strokeStyle = `rgba(226, 248, 255, ${((0.10 + pulse * 0.14) * (0.45 + v * 0.55)).toFixed(3)})`;
          ctx.lineWidth = 1.2 + v * 1.1;
          ctx.beginPath();
          ctx.moveTo(rx - wLen * 0.5, ry);
          ctx.quadraticCurveTo(rx, ry - (1.2 + v * 1.5), rx + wLen * 0.5, ry);
          ctx.stroke();
        }
        // 2) 极细腻的湖面阳光碎钻微闪（彻底移除生硬斜光柱，保持清澈纯净的天池水色）
        for (let k = 0; k < 14; k++) {
          const sx = tc.x + Math.sin(k * 2.3 + 0.5) * 760;
          const sy = 670 + (k / 14) * 310 + Math.cos(k * 3.1) * 18;
          if (sx < visLeft - 30 || sx > visRight + 30 || sy < visTop - 30 || sy > visBottom + 30) continue;
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (1.6 + (k % 3) * 0.5) + k * 1.7), 3);
          if (tw < 0.16) continue;
          const sz = 3.0 + tw * 5.5;
          ctx.strokeStyle = `rgba(255, 253, 244, ${(tw * 0.78 * (1 - weather.blizzard * 0.5)).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - sz, sy); ctx.lineTo(sx + sz, sy);
          ctx.moveTo(sx, sy - sz); ctx.lineTo(sx, sy + sz);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 顶幕乘槎河源头连续奔涌白浪（从天池豁口无缝加速流向悬桥与南崖！）
    if (curScene.def.chengchaRiver) {
      const rv = curScene.def.chengchaRiver;
      ctx.save();
      ctx.lineCap = 'round';
      const startOff = 48;
      const runSpan = Math.max(200, rv.totalLen - startOff);
      for (let k = 0; k < 8; k++) {
        const d0 = startOff + ((t * 180 + k * (runSpan / 8)) % runSpan);
        const p0 = Scenes.sampleChuteAtDist(rv, d0);
        const p1 = Scenes.sampleChuteAtDist(rv, Math.min(rv.totalLen, d0 + 62));
        const off = (k % 3 - 1) * 15;
        const fade = Math.min(1, (d0 - startOff) / 90);
        ctx.strokeStyle = `rgba(244, 253, 255, ${(0.72 * fade).toFixed(3)})`;
        ctx.lineWidth = k % 2 === 0 ? 4.8 : 3.2;
        ctx.beginPath();
        ctx.moveTo(p0.x + p0.nx * off, p0.y + p0.ny * off);
        ctx.lineTo(p1.x + p1.nx * off, p1.y + p1.ny * off);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 观景栈台与乘槎河悬桥迎风飘扬的「长白山红布/暖金祈福经幡」
    if (curScene.def.prayerFlagSpans) {
      ctx.save();
      const windPush = 0.35 + weather.blizzard * 0.85 + weather.gust * 0.7;
      curScene.def.prayerFlagSpans.forEach((sp, sIdx) => {
        if (Math.max(sp.x0, sp.x1) < visLeft - 40 || Math.min(sp.x0, sp.x1) > visRight + 40) return;
        const mx = (sp.x0 + sp.x1) * 0.5;
        const my = (sp.y0 + sp.y1) * 0.5 + 13 + Math.sin(t * 2.2 + sIdx) * (2.5 * windPush);
        // 细绳垂弧
        ctx.strokeStyle = 'rgba(72, 48, 36, 0.72)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sp.x0, sp.y0 - 24);
        ctx.quadraticCurveTo(mx, my - 24, sp.x1, sp.y1 - 24);
        ctx.stroke();

        // 5 枚交替迎风飘舞的朱砂红与暖姜黄祈福布条
        const cols = ['#d94538', '#f2b84b', '#d94538', '#f4f0e4', '#d94538'];
        for (let f = 0; f < 5; f++) {
          const u = (f + 0.5) / 5;
          const mu = 1 - u;
          const fx = mu * mu * sp.x0 + 2 * mu * u * mx + u * u * sp.x1;
          const fy = mu * mu * (sp.y0 - 24) + 2 * mu * u * (my - 24) + u * u * (sp.y1 - 24);
          const flutter = Math.sin(t * (4.6 + windPush * 2.4) + f * 1.1 + sIdx) * (4.5 + windPush * 4);
          const sweepX = -(5 + windPush * 9) + flutter * 0.35;
          ctx.fillStyle = cols[f];
          ctx.beginPath();
          ctx.moveTo(fx - 4.5, fy);
          ctx.lineTo(fx + 4.5, fy);
          ctx.lineTo(fx + 4.0 + sweepX, fy + 13 + flutter * 0.2);
          ctx.lineTo(fx - 4.0 + sweepX, fy + 12 - flutter * 0.15);
          ctx.closePath();
          ctx.fill();
        }
      });
      ctx.restore();
    }

    if (Ecology && curScene.ecology) {
      Ecology.drawGroundFeatures(ctx, curScene.ecology, t, visLeft, visTop, visRight, visBottom, currentMood.nightFactor || 0);
    }
    if (Harvest && Harvest.isActive()) Harvest.drawGroundLayer(ctx, t);

    // 宝点自然环境线索微光
    for (let i = 0; i < curScene.def.treasures.length; i++) {
      const sp = curScene.def.treasures[i];
      if (sp.harvested) continue;
      if (sp.rainbowOnly && weather.rainbowAlpha < 0.32) continue;
      const pulse = 0.5 + 0.5 * Math.sin(sp.glintPhase);
      const localSnow = curScene.snowField.sampleDepth(sp.x, sp.y);
      const windRevealed = sp.windReveal && localSnow < 0.34;
      ctx.save();
      if (windRevealed || sp.discovered) {
        ctx.fillStyle = windRevealed
          ? `rgba(176, 232, 255, ${(0.12 + 0.10 * pulse).toFixed(3)})`
          : `rgba(255, 232, 168, ${(0.10 + 0.08 * pulse).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
        const sz = 4.2 + pulse * 2.8;
        ctx.strokeStyle = windRevealed ? 'rgba(202, 244, 255, 0.88)' : 'rgba(255, 246, 206, 0.84)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sp.x - sz, sp.y - 9); ctx.lineTo(sp.x + sz, sp.y - 9);
        ctx.moveTo(sp.x, sp.y - 9 - sz); ctx.lineTo(sp.x, sp.y - 9 + sz);
        ctx.stroke();
      } else if (sp.kind === 'ginseng') {
        ctx.fillStyle = '#df4538';
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 2, 2.8, 0, Math.PI * 2); ctx.fill();
      } else if (sp.kind === 'antler') {
        // 雪窝里微露的一小截骨白鹿角尖（纯环境视觉线索！）
        ctx.strokeStyle = '#5c4638'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sp.x - 5, sp.y + 1); ctx.lineTo(sp.x + 7, sp.y - 7); ctx.stroke();
        ctx.strokeStyle = '#f4e7cf'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(sp.x - 5, sp.y + 1); ctx.lineTo(sp.x + 7, sp.y - 7); ctx.stroke();
      } else if (sp.kind === 'antique') {
        // 旧雪堆缝隙偶现的一缕温润铜光
        ctx.fillStyle = `rgba(242, 188, 76, ${0.35 + 0.45 * pulse})`;
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 1, 2.6 + pulse * 1.2, 0, Math.PI * 2); ctx.fill();
      }
      if (sp.kind === 'icefish') {
        ctx.strokeStyle = `rgba(218, 246, 255, ${0.38 + 0.32 * pulse})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 16 + pulse * 8, 10 + pulse * 5, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (sp.kind === 'honey') {
        // 蜜树洞周围悠闲盘旋的小山蜂环境动画
        for (let b = 0; b < 3; b++) {
          const ang = t * (2.6 + b * 0.5) + b * 2.1;
          const bx = sp.x + Math.cos(ang) * (18 + b * 4);
          const by = sp.y - 56 + Math.sin(ang * 1.4) * 11;
          ctx.fillStyle = '#f5bf3e';
          ctx.beginPath(); ctx.arc(bx, by, 2.3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (sp.kind === 'sulfur') {
        // 暖泉岩畔金黄硫磺晶簇环境实景
        ctx.fillStyle = '#f4d44c';
        ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 1.8;
        [[-7, 0, 12], [0, -2, 16], [7, 1, 11]].forEach(([ox, oy, h]) => {
          ctx.beginPath();
          ctx.moveTo(sp.x + ox - 4, sp.y + oy + 2);
          ctx.lineTo(sp.x + ox, sp.y + oy - h);
          ctx.lineTo(sp.x + ox + 4, sp.y + oy + 2);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        });
      }
      ctx.restore();
    }

    // 靠近可交互目标时的地面环境暖金波纹暗示（取代文字弹窗气泡）
    if (currentContextPrompt) {
      const cp = currentContextPrompt;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.8);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 132, ${0.42 + 0.34 * pulse})`;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(cp.groundX, cp.groundY, 34 + pulse * 14, 18 + pulse * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 228, 150, ${0.14 + 0.08 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(cp.groundX, cp.groundY, 28 + pulse * 8, 14 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    sonarRings.forEach(r => {
      const rad = 12 + r.age * r.maxR;
      ctx.save();
      ctx.strokeStyle = r.color; ctx.globalAlpha = (1 - r.age) * 0.85; ctx.lineWidth = 4 * (1 - r.age * 0.5);
      ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    });

    // LAYER 4：地面阴影
    const visibleProps = [];
    for (let i = 0; i < curScene.staticProps.length; i++) {
      const p = curScene.staticProps[i];
      if (p.x < visLeft - 380 || p.x > visRight + 380 || p.y < visTop - 160 || p.y > visBottom + 420) continue;
      visibleProps.push(p);
    }

    ctx.save();
    ctx.clip(curScene.groundClip);
    for (let i = 0; i < visibleProps.length; i++) {
      const p = visibleProps[i];
      drawContactAO(p.x, p.y, p.contactRx, p.contactRy);
      if (!p.castOblique) continue;
      if (p.kind === 'birch') {
        drawObliqueShadow(p.sprite.fullShadow, p.sprite.trunk.anchorX, p.sprite.trunk.anchorY, p.sprite.trunk.scale, p.x, p.y, p.scale, p.flip);
      } else {
        drawObliqueShadow(p.sprite.shadow, p.sprite.anchorX, p.sprite.anchorY, p.sprite.scale, p.x, p.y, p.scale, p.flip);
      }
    }
    const sledSp = sledHeavy ? Sprites.sledHeavy : Sprites.sledLight;
    drawContactAO(sled.x, sled.y, 34, 12);
    drawContactAO(player.x, player.y, 24, 9);
    drawObliqueShadow(sledSp.shadow, sledSp.anchorX, sledSp.anchorY, sledSp.scale, sled.x, sled.y, 1.0, sled.facing);
    const ps = playerRig.renderShadow(player, t, currentMood.shadowRgb);
    drawObliqueShadow(ps.canvas, ps.anchorX, ps.anchorY, 1.0, player.x, player.y, 1.0, 1);
    if (activePet && typeof activePet.renderShadow === 'function') {
      const petSh = activePet.renderShadow(t, currentMood.shadowRgb);
      drawObliqueShadow(petSh.sb.canvas, petSh.sb.anchorX, petSh.sb.anchorY, 1.0, petSh.x, petSh.y, 1.0, 1);
    }
    ctx.restore();

    if (!sledRide.active && !freeSled.active) {
      ctx.save();
      ctx.strokeStyle = '#5f402d'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath();
      const rx1 = playerRig.ropeAnchorX, ry1 = playerRig.ropeAnchorY;
      const rx2 = sled.x + sled.facing * 26, ry2 = sled.y - 12;
      const rSpan = Math.hypot(rx2 - rx1, ry2 - ry1);
      const sag = Math.max(4, Math.min(18, 16 - Math.max(0, rSpan - 42) * 0.24));
      ctx.moveTo(rx1, ry1); ctx.quadraticCurveTo((rx1 + rx2) * 0.5, (ry1 + ry2) * 0.5 + sag, rx2, ry2);
      ctx.stroke(); ctx.restore();
    }

    // LAYER 5：Y 轴排序渲染景物、弹性剪切树冠、动态半埋积雪与主角
    const renderList = [];
    for (let i = 0; i < visibleProps.length; i++) renderList.push({ y: visibleProps[i].y, type: 'static', data: visibleProps[i] });
    for (let i = 0; i < curScene.droppedItems.length; i++) renderList.push({ y: curScene.droppedItems[i].y, type: 'drop', data: curScene.droppedItems[i] });
    renderList.push({ y: sled.y, type: 'sled' });
    renderList.push({ y: player.y, type: 'player' });
    if (activePet && typeof activePet.draw === 'function') renderList.push({ y: activePet.y, type: 'pet' });
    if (Ecology && curScene.ecology) {
      const wlList = curScene.ecology.wildlife;
      for (let i = 0; i < wlList.length; i++) {
        const wa = wlList[i];
        if (wa.state === 'done' || wa.state === 'spooked') continue;
        if (wa.x < visLeft - 90 || wa.x > visRight + 90 || wa.y < visTop - 90 || wa.y > visBottom + 90) continue;
        renderList.push({ y: wa.kind === 'finch' && (wa.state === 'flying' || wa.state === 'circling' || wa.state === 'landing' || wa.state === 'flyAway') ? (wa.y + 120) : wa.y, type: 'animal', data: wa });
      }
      const sList = curScene.ecology.sanctuaries;
      for (let i = 0; i < sList.length; i++) {
        const s = sList[i];
        if (!s.standaloneGrotto) continue;
        if (s.returnOnly && !Ecology.isUnlocked(s.unlockKey)) continue;
        if (s.x < visLeft - 110 || s.x > visRight + 110 || s.y < visTop - 110 || s.y > visBottom + 110) continue;
        renderList.push({ y: s.y, type: 'sanctuary', data: s });
      }
      if (curScene.ecology.campfires) {
        const cfList = curScene.ecology.campfires;
        for (let i = 0; i < cfList.length; i++) {
          const cf = cfList[i];
          if (cf.x < visLeft - 90 || cf.x > visRight + 90 || cf.y < visTop - 90 || cf.y > visBottom + 90) continue;
          renderList.push({ y: cf.y, type: 'campfire', data: cf });
        }
      }
      if (curScene.ecology.stoneLanterns) {
        const slList = curScene.ecology.stoneLanterns;
        for (let i = 0; i < slList.length; i++) {
          const sl = slList[i];
          if (sl.x < visLeft - 90 || sl.x > visRight + 90 || sl.y < visTop - 90 || sl.y > visBottom + 90) continue;
          renderList.push({ y: sl.y, type: 'stoneLantern', data: sl });
        }
      }
      if (curScene.ecology.auroraLotus && !curScene.ecology.auroraLotus.harvested && Ecology.getAuroraBlend && Ecology.getAuroraBlend() > 0.35) {
        const lt = curScene.ecology.auroraLotus;
        renderList.push({ y: lt.y, type: 'snowLotus', data: lt });
      }
    }
    renderList.sort((a, b) => a.y - b.y);

    const hideBirch = !!(Harvest && Harvest.hidesHeroBirch());
    const hidePlayerGround = !!(Harvest && Harvest.hidesGroundPlayer());
    for (let i = 0; i < renderList.length; i++) {
      const item = renderList[i];
      if (item.type === 'static') {
        const p = item.data;
        if (hideBirch && p === curScene.heroBirchProp) continue;
        let shear = p.rustleOff || 0;
        if (p.swayAmp) {
          // 树冠摇曳完全由风力驱动且采用低频柔波：静林大雪稳如泰山，强风时优雅顺风微弯绝不抽搐抖动！
          const windMag = Math.min(1.0, weather.blizzard * 0.85 + weather.gust * 0.65);
          const slowWave = 0.5 + 0.5 * Math.sin((p.x - weather.gustWaveX) * 0.0024);
          const windBend = windMag * (0.036 + slowWave * 0.028);
          const slowBreath = Math.sin(t * (0.72 + windMag * 0.45) + p.swayPhase) * (p.swayAmp * (0.18 + windMag * 0.72));
          shear -= (windBend + slowBreath);
        }
        const dHere = (p.buryable || p.isTree) ? curScene.snowField.sampleDepth(p.x, p.y) : 0;
        // 低矮灌木/红松苗/雪岩在深雪下真实下沉半埋（与主角靴筒没雪一致）
        const clipBottomPx = p.isLowPlant ? Math.max(0, (dHere - 0.45) / 0.55) * 9.5 : 0;
        // 树冠厚雪压弯：挂雪越重树冠越微微下沉压宽，敲落或晴天消雪后恢复挺拔！
        const weightDroop = p.isTree ? Math.max(0, (p.snowLoad - 0.28) / 0.72) * 0.095 : 0;
        const treeBounce = p.bounceOff - weightDroop;

        if (p.kind === 'birch') {
          SnowPhysics.drawSpriteWithSnowLayers(ctx, p.sprite.trunk, p.x, p.y, p.scale, p.flip, shear * 0.35, p.bounceOff * 0.5 - weightDroop * 0.35, 1.0, 0, 0);
          SnowPhysics.drawSpriteWithSnowLayers(ctx, p.sprite.canopy, p.x, p.y, p.scale, p.flip, shear, treeBounce, p.canopyAlpha, p.snowLoad, 0);
        } else if (p.hasSnowLayers || clipBottomPx > 0.4) {
          SnowPhysics.drawSpriteWithSnowLayers(ctx, p.sprite, p.x, p.y, p.scale, p.flip, shear, treeBounce, p.bodyAlpha, p.snowLoad, clipBottomPx);
        } else {
          drawSpriteSheared(p.sprite, p.x, p.y, p.scale, p.flip, shear, treeBounce, p.bodyAlpha);
        }

        if (p.buryable) {
          SnowPhysics.drawDynamicBurialMound(ctx, p.x, p.y, p.buryRadius, dHere, false);
        } else if (p.isTree && dHere > 0.50) {
          SnowPhysics.drawDynamicBurialMound(ctx, p.x, p.y, p.contactRx * 0.72, dHere, true);
        }
      } else if (item.type === 'drop') {
        const di = item.data;
        const bob = Math.sin(t * 4.5 + di.bobPhase) * 2.5;
        drawSpriteSheared(Sprites.pineConeDrop, di.x, di.y + bob, 1.0, 1, 0, 0, 1.0);
      } else if (item.type === 'sled') {
        if (!sledRide.active && !freeSled.active) drawSpriteSheared(sledSp, sled.x, sled.y, 1.0, sled.facing, 0, 0, 1.0);
      } else if (item.type === 'player') {
        if (hidePlayerGround) continue;
        if (sledRide.active || freeSled.active) {
          const tilt = freeSled.active ? freeSled.tilt : 0;
          ctx.save();
          ctx.translate(player.x, player.y + 4);
          if (Math.abs(tilt) > 0.005) ctx.rotate(tilt * 0.45);
          ctx.translate(-player.x, -(player.y + 4));
          drawSpriteSheared(sledSp, player.x, player.y + 4, 1.04, sled.facing, tilt * 0.35, 0, 1.0);
          ctx.save(); ctx.translate(0, -14); playerRig.draw(ctx, player, t, 0); ctx.restore();
          ctx.restore();
        } else {
          const subPx = Math.max(0, (player.snowDepthHere - 0.38) / 0.62) * 16.5;
          playerRig.draw(ctx, player, t, subPx);
        }
      } else if (item.type === 'pet') {
        activePet.draw(ctx, t);
      } else if (item.type === 'animal' && Ecology) {
        Ecology.drawAnimal(ctx, item.data, t);
      } else if (item.type === 'sanctuary' && Ecology) {
        Ecology.drawSanctuary(ctx, item.data, t);
      } else if (item.type === 'campfire' && Ecology) {
        Ecology.drawCampfire(ctx, item.data, t);
      } else if (item.type === 'stoneLantern' && Ecology) {
        Ecology.drawStoneLantern(ctx, item.data, t);
      } else if (item.type === 'snowLotus' && Ecology) {
        Ecology.drawSnowLotus(ctx, item.data, t);
      }
    }

    if (Ecology && curScene.ecology) {
      Ecology.drawForegroundFX(ctx, curScene.ecology, player);
    }
    if (Harvest && Harvest.isActive()) {
      Harvest.drawForegroundLayer(ctx, t, Sprites, playerRig, player);
    }

    for (let i = 0; i < fallingClumps.length; i++) {
      const cl = fallingClumps[i];
      ctx.save();
      ctx.fillStyle = '#c4daf0';
      ctx.beginPath(); ctx.ellipse(cl.x, cl.y + 3, cl.r, cl.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath(); ctx.ellipse(cl.x - 1, cl.y, cl.r * 0.92, cl.r * 0.68, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (curScene.def.cabinPos && curScene.cabinProp) {
      const cp = curScene.def.cabinPos;
      smokePuffs.forEach(sp => {
        const a = sp.age;
        ctx.save();
        ctx.globalAlpha = Math.sin(a * Math.PI) * 0.56 * curScene.cabinProp.bodyAlpha;
        ctx.fillStyle = '#fffaf2';
        ctx.beginPath(); ctx.arc(cp.x + 64 + a * 78 + Math.sin(t * 1.4 + a * 6) * 8, cp.y - 196 - a * 135, 10 + a * 26, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(164, 188, 218, 0.48)'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.restore();
      });
    }
    breathPuffs.forEach(b => {
      const sz = b.size || 1.0;
      ctx.save(); ctx.globalAlpha = (1 - b.age) * 0.58; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(b.x, b.y, (4 + b.age * 9) * sz, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
    snowDigPuffs.forEach(p => {
      ctx.save(); ctx.globalAlpha = 1 - p.age; ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = '#92b0d4'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    });
    branchSnowPuffs.forEach(bp => {
      const u = bp.age / bp.life;
      ctx.save(); ctx.globalAlpha = Math.sin(u * Math.PI) * 0.85; ctx.fillStyle = '#fffdf9';
      ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r * (1 - u * 0.35), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
    warmthMotes.forEach(wm => {
      ctx.save(); ctx.globalAlpha = Math.sin(wm.age * Math.PI) * 0.78; ctx.fillStyle = '#ffd57e';
      ctx.beginPath(); ctx.arc(wm.x, wm.y, 2.6 + (1 - wm.age) * 1.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
    // 温泉热雾与冰瀑水汽：清晰两色阶赛璐璐小云团（彻底替换模糊径向渐变球！）
    steamPuffs.forEach(st => {
      const u = st.age / st.life;
      const a = Math.sin(u * Math.PI) * 0.62;
      if (a < 0.02) return;
      const rx = st.r * (0.72 + u * 0.65);
      const ry = rx * 0.62;
      ctx.save();
      ctx.globalAlpha = a;
      // 下侧淡冰青云影
      ctx.fillStyle = '#cfeeed';
      ctx.beginPath();
      ctx.ellipse(st.x, st.y + 2.2, rx * 1.06, ry * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();
      // 上侧蓬松奶油白云泡
      ctx.fillStyle = '#fffef9';
      ctx.beginPath();
      ctx.ellipse(st.x - rx * 0.14, st.y, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.ellipse(st.x + rx * 0.34, st.y + 1.0, rx * 0.62, ry * 0.64, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 无字环境悬浮星芒指示标（替代文字气泡，配合右下角圆形图形动作键）
    if (currentContextPrompt) {
      const cp = currentContextPrompt;
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
      const hy = cp.y + Math.sin(t * 4.2) * 4.5;
      ctx.save();
      const glow = ctx.createRadialGradient(cp.x, hy, 4, cp.x, hy, 32 + pulse * 10);
      glow.addColorStop(0, 'rgba(255, 226, 138, 0.65)');
      glow.addColorStop(1, 'rgba(255, 226, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cp.x, hy, 32 + pulse * 10, 0, Math.PI * 2); ctx.fill();

      const rx = 8.5 + pulse * 1.6, ry = 12 + pulse * 2.2;
      ctx.fillStyle = '#fff6d8';
      ctx.strokeStyle = '#533221';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cp.x, hy - ry);
      ctx.quadraticCurveTo(cp.x + rx * 0.35, hy - ry * 0.25, cp.x + rx, hy);
      ctx.quadraticCurveTo(cp.x + rx * 0.35, hy + ry * 0.25, cp.x, hy + ry);
      ctx.quadraticCurveTo(cp.x - rx * 0.35, hy + ry * 0.25, cp.x - rx, hy);
      ctx.quadraticCurveTo(cp.x - rx * 0.35, hy - ry * 0.25, cp.x, hy - ry);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 角色头顶轻手绘胶囊精力条（满精力自动隐身，按住 Shift 冲刺或恢复中丝滑浮现，零文字负担）
    if (!titleMode && !sledRide.active && !(Harvest && Harvest.isActive()) && player.staminaShowAlpha > 0.01) {
      const a = player.staminaShowAlpha;
      const bw = 46, bh = 7.5;
      const bx = player.x - bw * 0.5;
      const by = player.y - 99;
      const frac = Math.max(0, Math.min(1, player.stamina));

      ctx.save();
      ctx.globalAlpha = a;

      // 柔和托影
      ctx.fillStyle = 'rgba(42, 30, 24, 0.24)';
      ctx.beginPath();
      ctx.roundRect(bx + 1, by + 2, bw, bh, bh * 0.5);
      ctx.fill();

      // 暖羊皮底槽
      ctx.fillStyle = '#f6ebd5';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh * 0.5);
      ctx.fill();

      // 精力填充色（健康松青绿 → 低精力暖琥珀 → 力竭微脉动朱砂红）
      if (frac > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx + 1.2, by + 1.2, bw - 2.4, bh - 2.4, (bh - 2.4) * 0.5);
        ctx.clip();

        const fw = Math.max(3, (bw - 2.4) * frac);
        let fillCol, hiCol;
        if (player.exhausted) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 10.5);
          fillCol = pulse > 0.5 ? '#e54b3c' : '#cf382b';
          hiCol = '#ff9285';
        } else if (frac <= 0.32) {
          fillCol = '#eb9f36';
          hiCol = '#ffd784';
        } else {
          fillCol = '#5ec26e';
          hiCol = '#a6e89e';
        }
        ctx.fillStyle = fillCol;
        ctx.fillRect(bx + 1.2, by + 1.2, fw, bh - 2.4);
        // 顶部细柔水彩高光条
        ctx.fillStyle = hiCol;
        ctx.fillRect(bx + 1.2, by + 1.2, fw, 2.0);
        ctx.restore();
      }

      // 力竭恢复门槛刻度线（32% 处，直觉提示回满至此即可重新冲刺）
      if (player.exhausted) {
        const tx = bx + 1.2 + (bw - 2.4) * 0.32;
        ctx.strokeStyle = 'rgba(72, 46, 36, 0.58)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tx, by + 1.2);
        ctx.lineTo(tx, by + bh - 1.2);
        ctx.stroke();
      }

      // 暖棕手绘描边
      ctx.strokeStyle = '#3b261d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 四阶「老山客铜罗盘」大地图随身微光方位指针（零文字、轻颤直指最近未采奇珍/雪夜秘宝/隐藏秘境！）
    const curUpg = getUpgrades();
    if (!titleMode && curUpg.compass && !sledRide.active && !(Harvest && Harvest.isActive())) {
      let cTarget = null, cBest = 99999;
      const nfNow = currentMood.nightFactor || 0;
      if (Ecology && curScene.ecology) {
        const eb = Ecology.findNearestTarget(curScene.ecology, player.x, player.y, 99999, nfNow);
        if (eb) { cTarget = eb; cBest = Math.hypot(eb.x - player.x, eb.y - player.y); }
      }
      for (let i = 0; i < curScene.def.treasures.length; i++) {
        const sp = curScene.def.treasures[i];
        if (sp.harvested) continue;
        if (sp.rainbowOnly && weather.rainbowAlpha < 0.32) continue;
        const d = Math.hypot(sp.x - player.x, sp.y - player.y);
        if (d < cBest) { cBest = d; cTarget = { x: sp.x, y: sp.y, kind: 'treasure' }; }
      }
      if (cTarget && cBest > 68) {
        const ang = Math.atan2(cTarget.y - player.y, cTarget.x - player.x);
        const wobble = Math.sin(t * 7.2) * (cBest < 320 ? 0.09 : 0.04);
        const orbitR = 44;
        const cx = player.x + Math.cos(ang + wobble) * orbitR;
        const cy = player.y - 6 + Math.sin(ang + wobble) * (orbitR * 0.62);
        const isNightT = cTarget.kind === 'night';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang + wobble);
        ctx.fillStyle = isNightT ? 'rgba(134, 246, 232, 0.88)' : 'rgba(244, 194, 86, 0.88)';
        ctx.strokeStyle = '#3b261d'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(11, 0); ctx.lineTo(-5, -5.2); ctx.lineTo(-2, 0); ctx.lineTo(-5, 5.2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 暖光灯塔（主角提灯/防风铜马灯 + 木屋窗光 + 地窨子炉火 + 温泉微光）
    const beacon = weather.blizzard * 0.34;
    const hasWindLantern = !!curUpg.windLantern;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const jLanMul = getJournalBonuses().lanternRangeMul;
    const lRad = ((hasWindLantern ? 176 : 92) + weather.blizzard * 36 + (currentMood.nightFactor || 0) * (hasWindLantern ? 48 : 18)) * jLanMul;
    ctx.globalAlpha = Math.min(0.96, currentMood.lanternAlpha + beacon + (hasWindLantern ? 0.14 : 0));
    ctx.drawImage(Sprites.warmGlowDisk, playerRig.lanternWorldX - lRad, playerRig.lanternWorldY - lRad, lRad * 2, lRad * 2);
    if (curScene.def.cabinPos && curScene.cabinProp) {
      const cp = curScene.def.cabinPos;
      const cRad = 158 + weather.blizzard * 46;
      ctx.globalAlpha = Math.min(0.95, currentMood.lanternAlpha + 0.16 + beacon) * curScene.cabinProp.bodyAlpha;
      ctx.drawImage(Sprites.warmGlowDisk, cp.x - 38 - cRad, cp.y - 68 - cRad, cRad * 2, cRad * 2);
    }
    if (curScene.def.dugoutPos && curScene.dugoutProp) {
      const dp = curScene.def.dugoutPos;
      const dRad = 118 + weather.blizzard * 36;
      ctx.globalAlpha = Math.min(0.82, currentMood.lanternAlpha + 0.08 + beacon) * curScene.dugoutProp.bodyAlpha;
      ctx.drawImage(Sprites.warmGlowDisk, dp.x - 10 - dRad, dp.y - 26 - dRad, dRad * 2, dRad * 2);
    }
    if (curScene.def.deckLanternPos) {
      const lp = curScene.def.deckLanternPos;
      const dRad = 135 + weather.blizzard * 34;
      ctx.globalAlpha = Math.min(0.88, currentMood.lanternAlpha + 0.24 + beacon);
      ctx.drawImage(Sprites.warmGlowDisk, lp.x - dRad, lp.y - 12 - dRad, dRad * 2, dRad * 2);
    }
    if (curScene.def.alcovePos) {
      const ap = curScene.def.alcovePos;
      const aRad = 112 + weather.blizzard * 28;
      ctx.globalAlpha = Math.min(0.72, currentMood.lanternAlpha + 0.08 + beacon);
      ctx.drawImage(Sprites.warmGlowDisk, ap.x - aRad, ap.y - 18 - aRad, aRad * 2, aRad * 2);
    }
    if (Ecology && curScene.ecology && Ecology.getCampfireGlowPoints) {
      const cfGlows = Ecology.getCampfireGlowPoints(curScene.ecology);
      for (let i = 0; i < cfGlows.length; i++) {
        const cg = cfGlows[i];
        const flick = 0.92 + Math.sin(t * 12 + i * 2) * 0.08;
        const r = cg.r * flick;
        ctx.globalAlpha = Math.min(0.96, (0.54 + currentMood.lanternAlpha * 0.45 + beacon * 0.4) * flick);
        ctx.drawImage(Sprites.warmGlowDisk, cg.x - r, cg.y - r, r * 2, r * 2);
      }
    }
    if (Ecology && curScene.ecology && Ecology.getStoneLanternGlowPoints) {
      const slGlows = Ecology.getStoneLanternGlowPoints(curScene.ecology);
      for (let i = 0; i < slGlows.length; i++) {
        const sg = slGlows[i];
        const r = sg.r * (0.94 + Math.sin(t * 5 + i) * 0.06);
        ctx.globalAlpha = Math.min(0.95, 0.58 + currentMood.lanternAlpha * 0.35);
        ctx.drawImage(Sprites.warmGlowDisk, sg.x - r, sg.y - r, r * 2, r * 2);
      }
    }
    if (curScene.def.hotSpringTerraces) {
      ctx.globalAlpha = Math.min(0.62, currentMood.lanternAlpha + 0.08 + beacon * 0.75);
      curScene.def.hotSpringTerraces.forEach(hs => {
        const hRad = 135 + weather.blizzard * 34;
        ctx.drawImage(Sprites.warmGlowDisk, hs.x - hRad, hs.y - hRad, hRad * 2, hRad * 2);
      });
    } else if (curScene.def.hotSpring) {
      const hs = curScene.def.hotSpring;
      const hRad = 152 + weather.blizzard * 40;
      ctx.globalAlpha = Math.min(0.68, currentMood.lanternAlpha + 0.10 + beacon * 0.8);
      ctx.drawImage(Sprites.warmGlowDisk, hs.x - hRad, hs.y - hRad, hRad * 2, hRad * 2);
    }
    ctx.restore();

    ctx.restore(); // 退出世界相机变换

    // LAYER 6：屏幕空间气候反馈
    if (weather.blizzard > 0.06 || weather.gust > 0.24) {
      const sStr = Math.min(1, weather.blizzard * 0.92 + weather.gust * 0.55);
      const nSt = Math.floor(driftStreaks.length * sStr);
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < nSt; i++) {
        const ds = driftStreaks[i];
        const a = ds.alpha * sStr;
        const g = ctx.createLinearGradient(ds.x, ds.y, ds.x + ds.len, ds.y - ds.len * 0.14);
        g.addColorStop(0, 'rgba(242,249,255,0)'); g.addColorStop(0.45, `rgba(246,251,255,${a})`); g.addColorStop(1, 'rgba(242,249,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = ds.thickness * (1 + weather.gust * 0.4);
        ctx.beginPath(); ctx.moveTo(ds.x, ds.y); ctx.lineTo(ds.x + ds.len, ds.y - ds.len * 0.14); ctx.stroke();
      }
      ctx.restore();
    }

    if (snowDensity > 0.02) {
      const count = Math.floor(flakes.length * Math.min(1, snowDensity * 0.54));
      ctx.save();
      for (let i = 0; i < count; i++) {
        const f = flakes[i];
        ctx.globalAlpha = f.layer ? 0.88 : 0.64;
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        if (f.layer) { ctx.strokeStyle = 'rgba(154, 184, 218, 0.45)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      }
      ctx.restore();
    }

    // 雪夜深靛蓝夜幕 + 提灯暖光凿洞 + 冬夜繁星（离屏半分辨率合成，144Hz 零卡顿！）
    const nightF = currentMood.nightFactor || 0;
    if (nightF > 0.06) {
      const mw = Math.max(320, Math.ceil(viewW * 0.5));
      const mh = Math.max(180, Math.ceil(viewH * 0.5));
      if (nightMaskCanvas.width !== mw || nightMaskCanvas.height !== mh) {
        nightMaskCanvas.width = mw; nightMaskCanvas.height = mh;
      }
      const nctx = nightMaskCtx;
      nctx.save();
      nctx.globalCompositeOperation = 'source-over';
      nctx.clearRect(0, 0, mw, mh);
      // 柔和吉卜力冬夜月蓝底幕（最大不透明度 0.64，保留雪地剪影层次绝不死黑！）
      nctx.fillStyle = `rgba(14, 24, 52, ${(nightF * 0.64).toFixed(3)})`;
      nctx.fillRect(0, 0, mw, mh);

      // 坐标映射：世界坐标 -> 遮罩画布坐标
      const toMask = (wx, wy) => [
        ((wx - cam.x) * effectiveZoom + viewW * 0.5 + shX) * (mw / viewW),
        ((wy - cam.y) * effectiveZoom + viewH * 0.5 + shY) * (mh / viewH)
      ];
      const punchLight = (wx, wy, worldRad, strength) => {
        const [mx, my] = toMask(wx, wy);
        const r = Math.max(16, worldRad * effectiveZoom * (mw / viewW));
        if (mx + r < 0 || mx - r > mw || my + r < 0 || my - r > mh) return;
        const g = nctx.createRadialGradient(mx, my, r * 0.14, mx, my, r);
        g.addColorStop(0.00, `rgba(0, 0, 0, ${Math.min(1, strength).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(0, 0, 0, ${(strength * 0.62).toFixed(3)})`);
        g.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
        nctx.fillStyle = g;
        nctx.beginPath(); nctx.arc(mx, my, r, 0, Math.PI * 2); nctx.fill();
      };

      nctx.globalCompositeOperation = 'destination-out';
      const hasWL = !!getUpgrades().windLantern;
      // 主角提灯（普通 158px / 防风铜马灯 272px！）
      punchLight(playerRig.lanternWorldX, playerRig.lanternWorldY, (hasWL ? 272 : 158) * getJournalBonuses().lanternRangeMul, hasWL ? 0.96 : 0.86);
      if (curScene.def.cabinPos) punchLight(curScene.def.cabinPos.x - 36, curScene.def.cabinPos.y - 52, 235, 0.92);
      if (curScene.def.dugoutPos) punchLight(curScene.def.dugoutPos.x - 8, curScene.def.dugoutPos.y - 24, 175, 0.84);
      if (curScene.def.deckLanternPos) punchLight(curScene.def.deckLanternPos.x, curScene.def.deckLanternPos.y - 12, 200, 0.88);
      if (curScene.def.alcovePos) punchLight(curScene.def.alcovePos.x, curScene.def.alcovePos.y - 16, 165, 0.78);
      if (curScene.def.hotSpringTerraces) {
        curScene.def.hotSpringTerraces.forEach(hs => punchLight(hs.x, hs.y, 165, 0.68));
      }
      // 雪夜荧光秘宝 + 野外点燃篝火柔和凿光！
      if (Ecology && curScene.ecology) {
        const glows = Ecology.getNightGlowPoints(curScene.ecology, nightF);
        for (let i = 0; i < glows.length; i++) {
          punchLight(glows[i].x, glows[i].y, glows[i].r, glows[i].alpha);
        }
        if (Ecology.getCampfireGlowPoints) {
          const cfGlows = Ecology.getCampfireGlowPoints(curScene.ecology);
          for (let i = 0; i < cfGlows.length; i++) {
            punchLight(cfGlows[i].x, cfGlows[i].y, cfGlows[i].r * 1.12, cfGlows[i].alpha);
          }
        }
        if (Ecology.getStoneLanternGlowPoints) {
          const slGlows = Ecology.getStoneLanternGlowPoints(curScene.ecology);
          for (let i = 0; i < slGlows.length; i++) {
            punchLight(slGlows[i].x, slGlows[i].y, slGlows[i].r * 1.15, slGlows[i].alpha);
          }
        }
        if (curScene.def.id === 'summit' && Ecology.getAuroraBlend && Ecology.getAuroraBlend() > 0.25) {
          const ab = Ecology.getAuroraBlend();
          punchLight(1910, 965, 220 * ab, 0.72 * ab);
          punchLight(1910, 815, 210 * ab, 0.84 * ab);
        }
      }
      nctx.restore();

      ctx.drawImage(nightMaskCanvas, 0, 0, mw, mh, 0, 0, viewW, viewH);

      // 顶空清澈冬夜星点（避开高暴雪时自动淡隐）
      const starVis = nightF * (1 - weather.blizzard * 0.7);
      if (starVis > 0.12) {
        ctx.save();
        for (let i = 0; i < nightStars.length; i++) {
          const st = nightStars[i];
          const tw = 0.45 + 0.55 * Math.sin(t * 2.1 + st.phase);
          ctx.fillStyle = `rgba(240, 248, 255, ${(starVis * tw * 0.78).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.u * viewW, st.v * viewH, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ④ 幕天池「长白冬夜水彩极光奇观」（三座石灯齐明后于夜空优雅舒展流动的翡翠-青蓝-紫罗兰极光幕！）
      if (curScene.def.id === 'summit' && Ecology && Ecology.getAuroraBlend && Ecology.getAuroraBlend() > 0.02) {
        const ab = Ecology.getAuroraBlend() * Math.min(1, nightF * 1.25);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const bands = [
          { yBase: viewH * 0.13, amp: 24, freq: 0.0042, spd: 0.65, h: 125, c0: '76, 246, 202', c1: '92, 208, 255', a: 0.44 },
          { yBase: viewH * 0.20, amp: 30, freq: 0.0034, spd: -0.48, h: 110, c0: '98, 226, 255', c1: '162, 132, 248', a: 0.36 },
          { yBase: viewH * 0.08, amp: 18, freq: 0.0056, spd: 0.85, h: 92,  c0: '132, 255, 224', c1: '110, 216, 255', a: 0.32 }
        ];
        bands.forEach((bd, bi) => {
          const steps = 28;
          ctx.beginPath();
          for (let s = 0; s <= steps; s++) {
            const sx = (s / steps) * viewW;
            const wy = bd.yBase
              + Math.sin(sx * bd.freq + t * bd.spd + bi * 1.9) * bd.amp
              + Math.cos(sx * bd.freq * 1.7 - t * bd.spd * 0.7) * (bd.amp * 0.42);
            if (s === 0) ctx.moveTo(sx, wy); else ctx.lineTo(sx, wy);
          }
          for (let s = steps; s >= 0; s--) {
            const sx = (s / steps) * viewW;
            const wy = bd.yBase
              + Math.sin(sx * bd.freq + t * bd.spd + bi * 1.9) * bd.amp
              + Math.cos(sx * bd.freq * 1.7 - t * bd.spd * 0.7) * (bd.amp * 0.42)
              - bd.h * (0.72 + 0.28 * Math.sin(sx * 0.006 + t * 0.5 + bi));
            ctx.lineTo(sx, wy);
          }
          ctx.closePath();
          const ag = ctx.createLinearGradient(0, bd.yBase + 16, 0, bd.yBase - bd.h);
          ag.addColorStop(0.00, `rgba(${bd.c0}, 0)`);
          ag.addColorStop(0.24, `rgba(${bd.c0}, ${(bd.a * ab).toFixed(3)})`);
          ag.addColorStop(0.62, `rgba(${bd.c1}, ${(bd.a * 0.55 * ab).toFixed(3)})`);
          ag.addColorStop(1.00, `rgba(${bd.c1}, 0)`);
          ctx.fillStyle = ag;
          ctx.fill();
        });
        ctx.restore();
      }
    }

    if (currentMood.overlay !== 'rgba(255, 255, 255, 0)') {
      ctx.fillStyle = currentMood.overlay; ctx.fillRect(0, 0, viewW, viewH);
    }
    if (weather.blizzard > 0.02) {
      ctx.fillStyle = `rgba(92, 118, 152, ${weather.blizzard * 0.22 * (1 - player.shelterRatio * 0.35)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    const frostV = Math.max(0, Math.min(1, (0.86 - player.warmth) / 0.86));
    if (frostV > 0.015) {
      ctx.save();
      ctx.globalAlpha = frostV * frostV * (3 - 2 * frostV) * 0.90;
      ctx.drawImage(frostCornerCanvas, 0, 0, viewW, viewH);
      ctx.restore();
    }

    if (!titleMode && !(Harvest && Harvest.isActive())) drawSketchMiniMap();

    // 移动端触控半透明手绘浮动虚拟摇杆（松手自动隐身，零界面杂音）
    if (!titleMode && vJoy.active && !(Harvest && Harvest.isActive())) {
      ctx.save();
      ctx.fillStyle = 'rgba(250, 242, 226, 0.22)';
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.62)';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(vJoy.originX, vJoy.originY, vJoy.maxR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.strokeStyle = 'rgba(72, 48, 34, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(vJoy.originX, vJoy.originY, vJoy.maxR - 8, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = (vJoy.sprinting && !player.exhausted) ? 'rgba(116, 206, 118, 0.90)' : 'rgba(244, 174, 82, 0.84)';
      ctx.strokeStyle = '#3b261d';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(vJoy.curX, vJoy.curY, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 224, 0.65)';
      ctx.beginPath(); ctx.arc(vJoy.curX - 5, vJoy.curY - 5, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (titleMode && introCinematic.mistAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(242, 246, 252, ${introCinematic.mistAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }

    if (transition.alpha > 0.005) {
      const a = transition.alpha;
      ctx.save();
      ctx.fillStyle = `rgba(226, 238, 250, ${a.toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      if (transition.crossingText && a > 0.18) {
        const textA = Math.min(1, (a - 0.18) / 0.65);
        ctx.globalAlpha = textA;
        ctx.fillStyle = '#3f2e28';
        ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(transition.crossingText, viewW * 0.5, viewH * 0.48);
        ctx.strokeStyle = 'rgba(92, 70, 58, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(viewW * 0.5 - 72, viewH * 0.48 + 22);
        ctx.lineTo(viewW * 0.5 + 72, viewH * 0.48 + 22);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  let lastTime = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt, now * 0.001);
    render(now * 0.001);
  }

  requestAnimationFrame(loop);
})(window.Changbai2D);
