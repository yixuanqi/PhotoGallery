// Phase E1-R1 · 苍翠雨林第 4 层前景大气与光影系统（零外部素材 · 60+ FPS）
// 1) 离屏预烘 512×512 柔和树冠斑驳投影贴图（运行期按世界坐标慢速随风平移，零重绘开销）；
// 2) 在营火、瀑底碧潭、翡翠幽湖与深渊古榕天坑豁口投射克制的柔羽丁达尔斜光束；
// 3) 漂浮翡翠孢子微粒 + 间歇性林冠滴水涟漪，彻底营造原始雨林“满、湿、深”的包裹感。

import { clamp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';

const CANOPY_TILE = 512;

const GOD_RAY_CLEARINGS = Object.freeze([
  { x: 33600, y: 18820, z: -1.10, w: 195, h: 360, alpha: 0.16 }, // 落日巨瀑碧潭
  { x: 34560, y: 19860, z: -1.00, w: 160, h: 320, alpha: 0.15 }, // 落日碧潭营火
  { x: 35450, y: 22450, z: -1.00, w: 170, h: 320, alpha: 0.13 }, // 落日潭畔寨
  { x: 38200, y: 25050, z: -1.00, w: 185, h: 340, alpha: 0.14 }, // 古榕蔓祠
  { x: 40600, y: 23600, z: -1.00, w: 175, h: 330, alpha: 0.15 }, // 翡翠幽湖营火
  { x: 43800, y: 29400, z: -1.40, w: 235, h: 420, alpha: 0.18 }, // 深渊古榕天坑中央天光！
]);

function buildCanopyShadowTile() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = CANOPY_TILE;
  c.height = CANOPY_TILE;
  const g = c.getContext('2d');
  if (!g) return null;

  // 确定性无缝平铺树冠影块（每块在 3×3 环绕位置绘制，确保 512×512 拼接 100% 零接缝！）
  let s = 918273;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 24; i++) {
    const cx = rnd() * CANOPY_TILE;
    const cy = rnd() * CANOPY_TILE;
    const rx = 56 + rnd() * 88;
    const ry = rx * (0.48 + rnd() * 0.28);
    const rot = (rnd() - 0.5) * 1.2;
    const al = 0.08 + rnd() * 0.11;
    for (let ox = -CANOPY_TILE; ox <= CANOPY_TILE; ox += CANOPY_TILE) {
      for (let oy = -CANOPY_TILE; oy <= CANOPY_TILE; oy += CANOPY_TILE) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + rx < -20 || px - rx > CANOPY_TILE + 20 || py + ry < -20 || py - ry > CANOPY_TILE + 20) continue;
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        const rad = g.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        rad.addColorStop(0, `rgba(10, 32, 24, ${al.toFixed(3)})`);
        rad.addColorStop(0.62, `rgba(14, 42, 30, ${(al * 0.52).toFixed(3)})`);
        rad.addColorStop(1, 'rgba(14, 42, 30, 0)');
        g.fillStyle = rad;
        g.scale(1.0, ry / rx);
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }
  return c;
}

export function createRainforestAtmosphereSystem() {
  let canopyTile = null;
  const spores = [];
  for (let i = 0; i < 42; i++) {
    spores.push({
      ox: ((i * 397) % 1600) - 800,
      oy: ((i * 251) % 980) - 490,
      phase: i * 1.37,
      speed: 10 + (i % 5) * 4,
      r: 1.4 + (i % 3) * 0.75,
    });
  }
  const drips = [];
  for (let i = 0; i < 12; i++) {
    drips.push({
      ox: ((i * 461) % 1300) - 650,
      oy: ((i * 293) % 780) - 390,
      phase: i * 0.83,
      period: 2.2 + (i % 4) * 0.65,
    });
  }

  function computeRainforestPresence(camX, camY) {
    // 利用流域判定 + 渐变边距平滑淡入，避免跨界闪烁
    const b = resolveBasinAtPoint(camX, camY);
    if (b.id === 'rainforest') return 1.0;
    if (b.id === 'marsh_pass') return clamp((camX - 28600) / 3600, 0, 0.55);
    return 0;
  }

  function renderForeground(ctx, { camX, camY, viewRect, time = 0, timeId = 'dusk', renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    const presence = computeRainforestPresence(camX, camY);
    if (presence <= 0.02) return;

    if (!canopyTile) canopyTile = buildCanopyShadowTile();
    ctx.save();

    // 1. 树冠斑驳摇曳投影（世界坐标无缝平铺，营造“头顶全是遮天密林”包裹感！）
    if (canopyTile) {
      const swayX = Math.sin(time * 0.55) * 26 + Math.cos(time * 0.28) * 12;
      const swayY = Math.cos(time * 0.42) * 14;
      const x0 = Math.floor((viewRect.x1 - swayX) / CANOPY_TILE) * CANOPY_TILE + swayX;
      const y0 = Math.floor((viewRect.y1 - swayY) / CANOPY_TILE) * CANOPY_TILE + swayY;
      ctx.save();
      ctx.globalAlpha = presence * (timeId === 'night' ? 0.45 : 0.78);
      for (let py = y0; py <= viewRect.y2 + CANOPY_TILE; py += CANOPY_TILE) {
        for (let px = x0; px <= viewRect.x2 + CANOPY_TILE; px += CANOPY_TILE) {
          ctx.drawImage(canopyTile, px, py);
        }
      }
      ctx.restore();
    }

    // 2. 林间豁口斜射丁达尔光束（仅在白昼/暮色显现，极克制柔和无硬边！）
    if (timeId !== 'night') {
      ctx.save();
      for (let i = 0; i < GOD_RAY_CLEARINGS.length; i++) {
        const gr = GOD_RAY_CLEARINGS[i];
        const sy = gr.y - gr.z * CLIFF_H;
        if (gr.x < viewRect.x1 - 360 || gr.x > viewRect.x2 + 360 || sy < viewRect.y1 - 460 || sy > viewRect.y2 + 320) {
          continue;
        }
        const breath = 0.85 + 0.15 * Math.sin(time * 0.85 + i * 1.7);
        const alpha = gr.alpha * presence * breath;
        const grad = ctx.createLinearGradient(gr.x - 135, sy - gr.h, gr.x + 25, sy + 42);
        grad.addColorStop(0, `rgba(218, 248, 206, ${(alpha * 0.25).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(204, 244, 196, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.85, `rgba(164, 234, 198, ${(alpha * 0.48).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(164, 234, 198, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(gr.x - 145 - gr.w * 0.38, sy - gr.h);
        ctx.lineTo(gr.x - 145 + gr.w * 0.38, sy - gr.h);
        ctx.lineTo(gr.x + gr.w * 0.58, sy + 48);
        ctx.lineTo(gr.x - gr.w * 0.58, sy + 48);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. 漂浮翡翠孢子与林间萤火微粒（环绕视口柔和流转）
    const spanW = Math.max(1200, viewRect.x2 - viewRect.x1 + 260);
    const spanH = Math.max(760, viewRect.y2 - viewRect.y1 + 220);
    for (let i = 0; i < spores.length; i++) {
      const sp = spores[i];
      const wx = viewRect.x1 - 120 + (((sp.ox + time * sp.speed * 0.9 - viewRect.x1) % spanW) + spanW) % spanW;
      const wy = viewRect.y1 - 90 + (((sp.oy - time * sp.speed * 0.45 + Math.sin(time * 1.4 + sp.phase) * 24 - viewRect.y1) % spanH) + spanH) % spanH;
      const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.4 + sp.phase));
      const a = glow * presence * (timeId === 'night' ? 0.85 : 0.56);
      ctx.fillStyle = i % 3 === 0
        ? `rgba(218, 255, 224, ${a.toFixed(3)})`
        : `rgba(128, 242, 196, ${(a * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(wx, wy, sp.r * (0.85 + glow * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 间歇性树冠滴水微涟漪（增添潮湿林地呼吸感）
    ctx.lineWidth = 1.0;
    for (let i = 0; i < drips.length; i++) {
      const dp = drips[i];
      const u = ((time + dp.phase) % dp.period) / dp.period;
      if (u > 0.34) continue;
      const t = u / 0.34;
      const rx = viewRect.x1 + (((dp.ox - viewRect.x1) % spanW) + spanW) % spanW;
      const ry = viewRect.y1 + (((dp.oy - viewRect.y1) % spanH) + spanH) % spanH;
      const rad = 4 + t * 18;
      ctx.strokeStyle = `rgba(212, 248, 242, ${((1 - t) * 0.32 * presence).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  return {
    renderForeground,
  };
}
