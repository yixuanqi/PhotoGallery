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

    // 1) 初始化每个格子的地形暴露度与基准雪深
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

    // 2) 树木、灌木、岩石与建筑的「背风面」降低风口暴露度 -> 暴风雪时在物体西侧真实堆出厚雪包！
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

    // 3) 离屏动态积雪可视化画布（低分辨率双线性放大，极低 CPU/GPU 开销）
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
          // 晴雪消融 / 风口吹薄区域：露出湿润深灰黑玄武岩与暖棕冻土底色！
          const sc = clamp((0.36 - d) / 0.32, 0, 1);
          data[p]     = sceneDef.id === 'summit' ? 54 : 88;
          data[p + 1] = sceneDef.id === 'summit' ? 62 : 76;
          data[p + 2] = sceneDef.id === 'summit' ? 80 : 68;
          data[p + 3] = Math.round(sc * (sceneDef.id === 'summit' ? 168 : 118));
        } else if (d > 0.56) {
          // 大雪 / 背风厚积雪堆：蓬松冷亮厚粉雪覆盖，视觉上明显变厚！
          const dr = clamp((d - 0.56) / 0.44, 0, 1);
          data[p]     = 246;
          data[p + 1] = 251;
          data[p + 2] = 255;
          data[p + 3] = Math.round(dr * 172);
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

    // v1.2 强体感积雪演化：
    // - 晴雪微风 (<0.24)：明显日晒融雪压实，步履轻快，冻土草石渐露；
    // - 轻雪 (0.24..0.88)：全图柔和增厚；
    // - 鹅毛大雪 / 风雪 / 白毛风 (>=0.88)：全图迅速堆至没膝厚雪（仅高风口区被刮薄露出黑曜岩矿脉）！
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
          // 晴雪：积雪明显消融压实，拉出与暴雪的强烈反差！
          const sunK = 1 - snowDensity / 0.24;
          target = Math.max(0.14, baseDepth[i] * (0.76 - sunK * 0.28) - exp * 0.08);
        } else if (snowDensity >= 0.88 || blizzard > 0.12) {
          // 鹅毛大雪 -> 白毛风：风口(exp>0.66)强风吹蚀露黑岩与矿脉，其余全图迅速堆厚没膝！
          if (exp > 0.66 && blizzard > 0.18) {
            const scour = (exp - 0.66) / 0.34;
            target = Math.max(0.06, baseDepth[i] - scour * (0.36 + blizzard * 0.32 + gust * 0.14));
          } else {
            const shelter = clamp(1 - exp / 0.72, 0, 1);
            const stormAdd = 0.22 + (snowDensity - 0.88) * 0.20 + blizzard * 0.18;
            target = Math.min(1.0, baseDepth[i] + stormAdd * (0.55 + shelter * 0.65));
          }
        } else {
          // 轻雪：渐进增厚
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

    return {
      cols, rows, CELL,
      sampleDepth,
      sampleExposure,
      plowAt,
      depositClump,
      update,
      drawOverlay
    };
  }

  // 在灌木/石块/倒木底部动态绘制“随积雪增厚而半埋物体”的蓬松雪枕
  function drawDynamicBurialMound(ctx, x, y, radiusX, snowDepth) {
    if (snowDepth < 0.44) return;
    const bury = clamp((snowDepth - 0.44) / 0.56, 0, 1);
    const rx = radiusX * (0.82 + bury * 0.42);
    const ry = 7 + bury * 19;

    ctx.save();
    ctx.fillStyle = '#c4dcf2';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, rx + 4, ry * 0.68, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.ellipse(x - 1, y + 1, rx, ry * 0.85, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 166, 204, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(x - 1, y + 1, rx, ry * 0.85, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.restore();
  }

  // v1.2 树冠多层实时挂雪枕（随 snowLoad 肉眼可见增厚下压，晴天消融或敲落瞬间变轻！）
  function drawTreeSnowCapOverlay(ctx, p, shear, weightDroop = 0) {
    if (!p.isTree || p.snowLoad < 0.18) return;
    const extra = clamp((p.snowLoad - 0.18) / 0.82, 0, 1);
    const h = p.kind === 'birch' ? 168 : (p.isAlpine ? 114 : 154);
    const w = p.kind === 'birch' ? 54 : (p.isAlpine ? 48 : 62);
    const s = p.scale;
    const droopPx = weightDroop * 62 * s;
    const alpha = (0.28 + extra * 0.64) * (p.bodyAlpha || 1) * (p.canopyAlpha || 1);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.transform(1, 0, shear, 1, 0, 0);
    ctx.globalAlpha = alpha;

    function paintPillow(ox, oy, rx, ry) {
      ctx.fillStyle = '#c4dcf2';
      ctx.beginPath();
      ctx.ellipse(ox, oy + 3.2 * s, rx * 1.03, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.ellipse(ox - 1, oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 树顶主雪帽
    paintPillow(0, -h * s + droopPx, w * s * (0.62 + extra * 0.36), (7 + extra * 13) * s);

    // 雪量较重时，中下层侧枝同步堆起厚蓬松雪肩！
    if (extra > 0.32 && !p.isAlpine) {
      const sub = clamp((extra - 0.32) / 0.68, 0, 1);
      const midY = -h * 0.62 * s + droopPx * 1.15;
      const sideX = w * 0.56 * s;
      paintPillow(-sideX, midY, w * 0.44 * s * (0.6 + sub * 0.4), (5.5 + sub * 7.5) * s);
      paintPillow(sideX, midY + 5 * s, w * 0.42 * s * (0.6 + sub * 0.4), (5.0 + sub * 7.0) * s);
    }

    ctx.restore();
  }

  NS.SnowPhysics = {
    createSnowField,
    drawDynamicBurialMound,
    drawTreeSnowCapOverlay
  };
})(window.Changbai2D);
