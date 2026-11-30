window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function createSnowField(sceneDef, propsList) {
    const W = sceneDef.width;
    const H = sceneDef.height;
    const CELL = Math.max(W, H) > 3600 ? 54 : 44;
    const cols = Math.ceil(W / CELL);
    const rows = Math.ceil(H / CELL);
    const count = cols * rows;

    const depth = new Float32Array(count);      // 0.0 (风蚀裸岩/融雪冻土) .. 1.0 (没膝深雪)
    const baseDepth = new Float32Array(count);  // 基准平衡雪深
    const windExp = new Float32Array(count);    // 0.0 (背风积雪窝) .. 1.0 (迎风风口)
    const walkable = new Uint8Array(count);
    const onIceCell = new Uint8Array(count);

    for (let r = 0; r < rows; r++) {
      const wy = r * CELL + CELL * 0.5;
      for (let c = 0; c < cols; c++) {
        const wx = c * CELL + CELL * 0.5;
        const idx = r * cols + c;
        const ok = sceneDef.isWalkableGround(wx, wy);
        walkable[idx] = ok ? 1 : 0;
        const iceHere = !!(sceneDef.isOnIce && sceneDef.isOnIce(wx, wy));
        onIceCell[idx] = iceHere ? 1 : 0;
        if (!ok) {
          depth[idx] = 0;
          baseDepth[idx] = 0;
          windExp[idx] = 0.5;
          continue;
        }

        const exp = clamp(sceneDef.getWindExposure(wx, wy), 0, 1);
        windExp[idx] = exp;
        const initD = sceneDef.id === 'summit'
          ? clamp(0.60 - exp * 0.34, 0.22, 0.72)
          : clamp(0.54 - exp * 0.20, 0.26, 0.66);
        depth[idx] = initD;
        baseDepth[idx] = initD;
      }
    }

    // 树木、灌木、岩石与建筑的「背风面」（西侧）降低风口暴露度 -> 暴风雪时在物体西侧堆出厚雪包
    for (let i = 0; i < propsList.length; i++) {
      const p = propsList[i];
      const leeX = p.x - 34;
      const leeY = p.y + 4;
      const rad = p.kind === 'cabin' ? 128 : (p.isTree ? 82 : 56);
      const c0 = Math.max(0, Math.floor((leeX - rad) / CELL));
      const c1 = Math.min(cols - 1, Math.ceil((leeX + rad) / CELL));
      const r0 = Math.max(0, Math.floor((leeY - rad) / CELL));
      const r1 = Math.min(rows - 1, Math.ceil((leeY + rad) / CELL));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const idx = r * cols + c;
          if (!walkable[idx] || onIceCell[idx]) continue;
          const d = Math.hypot((c + 0.5) * CELL - leeX, (r + 0.5) * CELL - leeY);
          if (d < rad) {
            const k = 1 - d / rad;
            windExp[idx] = Math.max(0.04, windExp[idx] - k * 0.44);
            depth[idx] = Math.min(0.88, depth[idx] + k * 0.14);
            baseDepth[idx] = Math.min(0.82, baseDepth[idx] + k * 0.12);
          }
        }
      }
    }

    const visCanvas = document.createElement('canvas');
    visCanvas.width = cols;
    visCanvas.height = rows;
    const visCtx = visCanvas.getContext('2d');
    const imgData = visCtx.createImageData(cols, rows);
    let dirty = true;
    let accumTimer = 0;

    function rebuildVisual() {
      const data = imgData.data;
      for (let i = 0; i < count; i++) {
        const p = i * 4;
        if (!walkable[i] || onIceCell[i]) {
          data[p + 3] = 0;
          continue;
        }
        const d = depth[i];
        if (d < 0.36) {
          // 晴雪消融 / 风口吹薄区域：高海拔天池/熔岩峡谷/冰瀑谷改用清透冷冰蓝浅影，彻底避免白雪上出现脏灰褐污斑
          const sc = clamp((0.36 - d) / 0.32, 0, 1);
          const isAlpineClean = (sceneDef.id === 'summit' || sceneDef.id === 'canyon' || sceneDef.id === 'lake');
          data[p]     = isAlpineClean ? 156 : 98;
          data[p + 1] = isAlpineClean ? 178 : 86;
          data[p + 2] = isAlpineClean ? 206 : 78;
          data[p + 3] = Math.round(sc * (isAlpineClean ? 48 : 86));
        } else if (d > 0.54) {
          // 大雪 / 背风厚积雪堆：清亮蓬松厚粉雪层，干净盖住树下深色松针暗斑！
          const dr = clamp((d - 0.54) / 0.46, 0, 1);
          data[p]     = 249;
          data[p + 1] = 252;
          data[p + 2] = 255;
          data[p + 3] = Math.round(dr * 214);
        } else {
          data[p + 3] = 0;
        }
      }
      visCtx.putImageData(imgData, 0, 0);
      dirty = false;
    }

    rebuildVisual();

    function sampleDepth(wx, wy) {
      const fx = wx / CELL - 0.5;
      const fy = wy / CELL - 0.5;
      const c0 = clamp(Math.floor(fx), 0, cols - 1);
      const r0 = clamp(Math.floor(fy), 0, rows - 1);
      const c1 = Math.min(cols - 1, c0 + 1);
      const r1 = Math.min(rows - 1, r0 + 1);
      const ux = clamp(fx - c0, 0, 1);
      const uy = clamp(fy - r0, 0, 1);
      const d00 = depth[r0 * cols + c0];
      const d10 = depth[r0 * cols + c1];
      const d01 = depth[r1 * cols + c0];
      const d11 = depth[r1 * cols + c1];
      return (d00 * (1 - ux) + d10 * ux) * (1 - uy) + (d01 * (1 - ux) + d11 * ux) * uy;
    }

    function sampleExposure(wx, wy) {
      const c = clamp(Math.floor(wx / CELL), 0, cols - 1);
      const r = clamp(Math.floor(wy / CELL), 0, rows - 1);
      return windExp[r * cols + c];
    }

    function plowAt(wx, wy, strength = 0.22) {
      const c = clamp(Math.floor(wx / CELL), 0, cols - 1);
      const r = clamp(Math.floor(wy / CELL), 0, rows - 1);
      const idx = r * cols + c;
      if (!walkable[idx] || onIceCell[idx]) return;
      const before = depth[idx];
      if (before > 0.28) {
        depth[idx] = Math.max(0.24, before - strength * 0.48);
        dirty = true;
      }
    }

    function depositClump(wx, wy, amount = 0.24) {
      const c = clamp(Math.floor(wx / CELL), 0, cols - 1);
      const r = clamp(Math.floor(wy / CELL), 0, rows - 1);
      const idx = r * cols + c;
      if (!walkable[idx] || onIceCell[idx]) return;
      depth[idx] = Math.min(1.0, depth[idx] + amount);
      dirty = true;
    }

    function update(dt, snowDensity, blizzard, gust) {
      accumTimer += dt;
      if (accumTimer < 0.16) return;
      const stepDt = accumTimer;
      accumTimer = 0;

      let changed = false;
      for (let i = 0; i < count; i++) {
        if (!walkable[i] || onIceCell[i]) continue;
        const exp = windExp[i];
        let target;
        if (snowDensity < 0.24) {
          const sunK = 1 - snowDensity / 0.24;
          target = Math.max(0.14, baseDepth[i] * (0.76 - sunK * 0.28) - exp * 0.08);
        } else if (snowDensity >= 0.88 || blizzard > 0.12) {
          if (exp > 0.66 && blizzard > 0.18) {
            const scour = (exp - 0.66) / 0.34;
            target = Math.max(0.06, baseDepth[i] - scour * (0.36 + blizzard * 0.32 + gust * 0.14));
          } else {
            const shelter = clamp(1 - exp / 0.72, 0, 1);
            const stormAdd = 0.22 + (snowDensity - 0.88) * 0.20 + blizzard * 0.18;
            target = Math.min(1.0, baseDepth[i] + stormAdd * (0.55 + shelter * 0.65));
          }
        } else {
          const u = (snowDensity - 0.24) / 0.64;
          target = Math.min(0.88, baseDepth[i] + (0.04 + u * 0.22) * (1 - exp * 0.36));
        }

        const rate = snowDensity < 0.24
          ? 0.22
          : (blizzard > 0.15 ? (0.26 + gust * 0.18) : (0.14 + snowDensity * 0.08));
        const next = depth[i] + (target - depth[i]) * Math.min(1, stepDt * rate);
        if (Math.abs(next - depth[i]) > 0.003) {
          depth[i] = next;
          changed = true;
        }
      }

      if (changed || dirty) rebuildVisual();
    }

    function drawOverlay(ctx, visLeft, visTop, visW, visH) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        visCanvas,
        visLeft / CELL, visTop / CELL, visW / CELL, visH / CELL,
        visLeft, visTop, visW, visH
      );
      ctx.restore();
    }

    function dispose() {
      visCanvas.width = 0;
      visCanvas.height = 0;
    }

    return {
      cols, rows, CELL,
      sampleDepth,
      sampleExposure,
      plowAt,
      depositClump,
      update,
      drawOverlay,
      dispose
    };
  }

  // v1.3 有机双瓣顺风雪墩（彻底告别平底半圆贴片！底部呈自然弧面柔和渐隐融入雪地！）
  function drawDynamicBurialMound(ctx, x, y, radiusX, snowDepth, isTreeBase = false) {
    const threshold = isTreeBase ? 0.50 : 0.44;
    if (snowDepth < threshold) return;
    const bury = clamp((snowDepth - threshold) / (1.0 - threshold), 0, 1);
    const rx = radiusX * (isTreeBase ? (0.76 + bury * 0.36) : (0.86 + bury * 0.42));
    const ry = isTreeBase ? (4.5 + bury * 10.5) : (6.5 + bury * 15.5);
    // 风自东向西吹，背风侧(西/左)积雪略厚略宽，呈现真实风塑不对称感
    const leeShift = -rx * (0.12 + bury * 0.06);
    const cx = x + leeShift;
    const botDip = ry * 0.58 + 3.5;

    ctx.save();

    // 1) 柔和背阴冷蓝雪底晕（无缝承接周围地面雪面）
    const shG = ctx.createLinearGradient(cx, y - ry * 0.8, cx, y + botDip + 4);
    shG.addColorStop(0.0, `rgba(182, 210, 238, ${(0.34 + bury * 0.32).toFixed(3)})`);
    shG.addColorStop(0.62, `rgba(202, 224, 246, ${(0.22 + bury * 0.22).toFixed(3)})`);
    shG.addColorStop(1.0, 'rgba(220, 236, 252, 0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.12, y + 2);
    ctx.bezierCurveTo(cx - rx * 0.92, y - ry * 1.05, cx - rx * 0.26, y - ry * 1.12, cx + rx * 0.14, y - ry * 0.72);
    ctx.bezierCurveTo(cx + rx * 0.48, y - ry * 0.96, cx + rx * 0.94, y - ry * 0.62, cx + rx * 1.02, y + 2);
    ctx.quadraticCurveTo(cx, y + botDip + 5, cx - rx * 1.12, y + 2);
    ctx.closePath();
    ctx.fill();

    // 2) 主体双瓣蓬松奶油雪枕（底部向下柔弧 + 垂直渐变溶入雪地，零硬直线切边！）
    const fg = ctx.createLinearGradient(cx, y - ry * 1.05, cx, y + botDip);
    fg.addColorStop(0.0, '#fffdf9');
    fg.addColorStop(0.58, '#f5fafe');
    fg.addColorStop(0.84, 'rgba(240, 248, 255, 0.72)');
    fg.addColorStop(1.0, 'rgba(240, 248, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.04, y + 1);
    ctx.bezierCurveTo(cx - rx * 0.86, y - ry * 1.12, cx - rx * 0.22, y - ry * 1.18, cx + rx * 0.12, y - ry * 0.76);
    ctx.bezierCurveTo(cx + rx * 0.44, y - ry * 0.98, cx + rx * 0.88, y - ry * 0.66, cx + rx * 0.96, y + 1);
    ctx.quadraticCurveTo(cx, y + botDip, cx - rx * 1.04, y + 1);
    ctx.closePath();
    ctx.fill();

    // 3) 仅在受光雪脊上缘轻描一笔绘本雪线（两端自然淡出，绝不描底边！）
    ctx.strokeStyle = `rgba(126, 158, 196, ${(0.28 + bury * 0.42).toFixed(3)})`;
    ctx.lineWidth = isTreeBase ? 1.8 : 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.84, y - ry * 0.16);
    ctx.bezierCurveTo(cx - rx * 0.68, y - ry * 1.06, cx - rx * 0.18, y - ry * 1.12, cx + rx * 0.12, y - ry * 0.74);
    ctx.bezierCurveTo(cx + rx * 0.42, y - ry * 0.92, cx + rx * 0.76, y - ry * 0.62, cx + rx * 0.84, y - ry * 0.12);
    ctx.stroke();

    ctx.restore();
  }

  // v1.3 原生贴合植物轮廓的多阶积雪绘制器（彻底取代粗糙浮空椭圆！支持真深雪半埋裁切！）
  function drawSpriteWithSnowLayers(ctx, sp, x, y, scale = 1.0, flip = 1, shear = 0, bounceY = 0, alpha = 1.0, snowLoad = 0, clipBottomPx = 0) {
    const s = sp.scale * scale;
    ctx.save();
    ctx.translate(x, y);

    // 真深雪半埋裁切：灌木/松苗/雪岩底部真实没入积雪线以下！
    if (clipBottomPx > 0.4) {
      ctx.beginPath();
      ctx.rect(-520, -920, 1040, 920 - clipBottomPx);
      ctx.clip();
    }

    if (shear) ctx.transform(1, 0, shear, 1, 0, 0);
    if (bounceY) ctx.scale(1 - bounceY * 0.25, 1 + bounceY * 0.35);
    if (alpha < 0.995) ctx.globalAlpha = alpha;
    ctx.scale(flip * s, s);

    // 基底画布（青翠松针 / 红果灌木 / 白桦云冠）
    ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY);

    // 严格贴合同一植物轮廓与弹性剪切变形的中雪/厚雪手绘披肩层
    if (snowLoad > 0.12) {
      if (sp.snowMid) {
        const midA = clamp((snowLoad - 0.14) / 0.48, 0, 1);
        if (midA > 0.01) {
          ctx.globalAlpha = alpha * midA;
          ctx.drawImage(sp.snowMid, -sp.anchorX, -sp.anchorY);
        }
        if (sp.snowHeavy && snowLoad > 0.48) {
          const heavyA = clamp((snowLoad - 0.48) / 0.50, 0, 1);
          if (heavyA > 0.01) {
            ctx.globalAlpha = alpha * heavyA;
            ctx.drawImage(sp.snowHeavy, -sp.anchorX, -sp.anchorY);
          }
        }
      } else if (sp.snowHeavy && snowLoad > 0.32) {
        const heavyA = clamp((snowLoad - 0.32) / 0.66, 0, 1);
        if (heavyA > 0.01) {
          ctx.globalAlpha = alpha * heavyA;
          ctx.drawImage(sp.snowHeavy, -sp.anchorX, -sp.anchorY);
        }
      }
    }

    ctx.restore();
  }

  NS.SnowPhysics = {
    createSnowField,
    drawDynamicBurialMound,
    drawSpriteWithSnowLayers
  };
})(window.Changbai2D);
