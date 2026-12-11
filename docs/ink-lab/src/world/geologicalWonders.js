// 地貌奇观层 · 4 座手绘水墨天然奇观（跨谷丹霞石拱 / 飞瀑翡翠寒潭 / 双峰锁雪一线天 / 赤崖风蚀断龙骨）
// 渲染采用三层纵深结构：
// 1) drawGroundLayer()：地面巨拱投影、翡翠寒潭水波与潭边青苔；
// 2) collectBaseDrawables()：左右拱脚岩墩与巨石压入统一 Y 排序队列，与主角/敌兵精确遮挡；
// 3) drawOverheadLayer()：凌空石拱顶桥与双峰冰檐绘于角色层之上（主角穿行其下时平滑微透，不丢角色视野！）。

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const INK_LINE = '#1b140f';
const DOMAIN_INK = '#110f0d';

export const GEOLOGICAL_WONDER_SPECS = Object.freeze([
  {
    id: 'wonder_danxia_arch',
    factKey: 'wonder_seen_danxia_arch',
    name: '红霞天门 · 天然丹霞石拱',
    subTitle: '西风沙口天然奇观 · 风蚀石桥凌空横跨古道',
    regionId: 'west_pass',
    kind: 'danxia_arch',
    x: 5380,
    y: 9560,
    discoverR: 320,
    spanHalf: 138,
    archH: 158,
  },
  {
    id: 'wonder_waterfall_grotto',
    factKey: 'wonder_seen_waterfall_grotto',
    name: '飞瀑寒潭 · 翡翠悬瀑深潭',
    subTitle: '南河谷天然奇观 · 悬瀑垂落清潭，涤尘稳架',
    regionId: 'south_river',
    kind: 'waterfall_grotto',
    x: 15800,
    y: 12490,
    discoverR: 300,
    poolRx: 145,
    poolRy: 64,
  },
  {
    id: 'wonder_twin_frost_spires',
    factKey: 'wonder_seen_twin_frost_spires',
    name: '双峰锁雪 · 冰裂一线天',
    subTitle: '北域雪岭天然奇观 · 双刃雪峰夹峙盘山古道',
    regionId: 'north_snow',
    kind: 'twin_spires',
    x: 14550,
    y: 4650,
    discoverR: 320,
    spanHalf: 132,
    spireH: 196,
  },
  {
    id: 'wonder_dragon_spine_crag',
    factKey: 'wonder_seen_dragon_spine_crag',
    name: '赤崖断龙骨 · 风蚀巨岩肋',
    subTitle: '东关古道天然奇观 · 弧形风蚀岩肋如巨龙脊骨',
    regionId: 'east_road',
    kind: 'dragon_spine',
    x: 16420,
    y: 9540,
    discoverR: 310,
    spanHalf: 136,
    archH: 142,
  },
]);

export function createGeologicalWondersSystem({ heightCache }) {
  const wonders = GEOLOGICAL_WONDER_SPECS.map((sp, idx) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
    discovered: false,
    overheadAlpha: 1.0,
    seed: idx * 31.7 + 7,
  }));

  function countDiscovered(worldFacts) {
    let n = 0;
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (w.discovered || (worldFacts && worldFacts.has(w.factKey))) n += 1;
    }
    return n;
  }

  function update(dt, { hero, worldFacts = null, onWonderDiscovered = null } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;

    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (!w.discovered && worldFacts && worldFacts.has(w.factKey)) {
        w.discovered = true;
      }
      const dx = hero.x - w.x;
      const dy = hero.y - w.y;
      const dist = Math.hypot(dx, dy);

      // 首次踏入自然奇观视野触发诗意题名与永久记录
      if (!w.discovered && dist <= w.discoverR) {
        w.discovered = true;
        if (worldFacts) worldFacts.set(w.factKey, true);
        onWonderDiscovered?.(w, countDiscovered(worldFacts));
      }

      // 仅当主角真正行至奇观实体背后被遮挡时才微透，中路通畅行进或立于拱下通道时保持 100% 实心峭拔！
      const spH = w.spanHalf || 132;
      let underOverhead = false;
      if (w.kind === 'twin_spires') {
        // 双峰分列东西两侧，中路天然开阔绝不遮挡；仅绕至左/右雪峰正后方时微透
        underOverhead = Math.abs(Math.abs(dx) - (spH - 10)) < 44 && dy < -56 && dy > -210;
      } else if (w.kind !== 'waterfall_grotto') {
        // 凌空石拱与断龙骨拱腹高悬于 y - 130 之上，仅当主角走到拱桥正北后方 (dy ∈ [-185, -62]) 才微透
        underOverhead = Math.abs(dx) < spH + 14 && dy < -62 && dy > -185;
      }
      w.overheadAlpha = lerp(w.overheadAlpha, underOverhead ? 0.48 : 1.0, Math.min(1, dt * 8));

      // 翡翠悬瀑寒潭专属交互：立于潭边清凉水雾中自动涤去油污、缓慢稳架回气
      if (w.kind === 'waterfall_grotto' && dist <= 185 && hero.hp > 0) {
        hero.posture = Math.max(0, (hero.posture || 0) - 22 * dt);
        hero.stamina = Math.min(hero.maxStamina || 100, (hero.stamina || 0) + 16 * dt);
        if (hero.hp < hero.maxHp) hero.hp = Math.min(hero.maxHp, hero.hp + 2.5 * dt);
      }
    }
  }

  /** 地面层：凌空石拱投射大影 + 翡翠寒潭清澈水潭与同心波纹 */
  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    if (!viewRect) return;

    ctx.save();
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 360 || w.x > viewRect.x2 + 360 || sy < viewRect.y1 - 320 || sy > viewRect.y2 + 320) continue;

      ctx.save();
      ctx.translate(w.x, sy);

      if (w.kind === 'waterfall_grotto') {
        // 翡翠悬瀑深潭（深翠潭心 -> 暖青浅岸 -> 动态同心水波与潭雾）
        const rx = w.poolRx || 145;
        const ry = w.poolRy || 64;
        if (!isDomain && Number.isFinite(rx) && rx > 8) {
          const pg = ctx.createRadialGradient(0, -6, rx * 0.10, 0, 0, rx);
          pg.addColorStop(0, 'rgba(36, 98, 102, 0.88)');
          pg.addColorStop(0.55, 'rgba(66, 134, 132, 0.72)');
          pg.addColorStop(0.84, 'rgba(116, 168, 158, 0.42)');
          pg.addColorStop(1, 'rgba(116, 168, 158, 0)');
          ctx.save();
          ctx.scale(1, ry / rx);
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          // 3 圈自瀑底扩散的清透水波
          ctx.lineWidth = 1.4;
          for (let r = 0; r < 3; r++) {
            const ph = (time * 0.48 + r * 0.33) % 1;
            const rrx = 16 + ph * (rx * 0.74);
            const rry = 7 + ph * (ry * 0.72);
            const a = (1 - ph) * 0.56;
            ctx.strokeStyle = `rgba(226, 248, 246, ${a.toFixed(3)})`;
            ctx.beginPath(); ctx.ellipse(0, -14, rrx, rry, 0, 0, Math.PI * 2); ctx.stroke();
          }
        } else {
          ctx.strokeStyle = 'rgba(17, 15, 13, 0.55)';
          ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
        }
      } else {
        // 凌空石拱 / 双峰锁雪 / 龙骨岩肋：地面宽阔横跨暗影（清晰预告头顶巨构！）
        const shRx = (w.spanHalf || 134) * 1.15;
        const shRy = 38;
        if (!isDomain) {
          ctx.save();
          ctx.translate(18, 16);
          ctx.scale(1, shRy / shRx);
          const sg = ctx.createRadialGradient(0, 0, shRx * 0.14, 0, 0, shRx);
          sg.addColorStop(0, 'rgba(20, 15, 12, 0.34)');
          sg.addColorStop(0.65, 'rgba(24, 18, 14, 0.16)');
          sg.addColorStop(1, 'rgba(24, 18, 14, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.arc(0, 0, shRx, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Y 排序基底岩墩层（保证角色从拱门南北穿过时与左右岩柱正确前后遮挡） */
  function collectBaseDrawables(drawQueue, { viewRect, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 360 || w.x > viewRect.x2 + 360 || sy < viewRect.y1 - 320 || sy > viewRect.y2 + 320) continue;

      if (w.kind === 'waterfall_grotto') {
        // 寒潭两侧青苔卧石与小松
        for (const side of [-1, 1]) {
          const bx = w.x + side * 124;
          const by = w.y + (side === -1 ? -18 : 14);
          const bsy = by - w.terrainZ * CLIFF_H;
          drawQueue.push({
            y: by,
            draw: (ctx) => {
              ctx.save();
              ctx.translate(bx, bsy);
              ctx.fillStyle = sil ? DOMAIN_INK : '#54645c';
              ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(-32, 6); ctx.lineTo(-24, -22); ctx.lineTo(8, -28); ctx.lineTo(30, -10); ctx.lineTo(26, 6);
              ctx.closePath(); ctx.fill(); ctx.stroke();
              if (!sil) {
                ctx.fillStyle = 'rgba(72, 118, 86, 0.55)';
                ctx.beginPath(); ctx.ellipse(-4, -18, 18, 6.5, -0.1, 0, Math.PI * 2); ctx.fill();
              }
              ctx.restore();
            },
          });
        }
        continue;
      }

      // 左右双巨岩墩（南北间距留足 240+ px 宽阔通道，绝不卡人！）
      const spH = w.spanHalf || 136;
      const isSnow = w.kind === 'twin_spires';
      const isSpine = w.kind === 'dragon_spine';
      for (const side of [-1, 1]) {
        const px = w.x + side * spH;
        const py = w.y;
        const psy = py - w.terrainZ * CLIFF_H;
        drawQueue.push({
          y: py + 8,
          draw: (ctx) => {
            ctx.save();
            if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 4; }
            ctx.translate(px, psy);
            // 岩墩贴地暗影
            ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
            ctx.beginPath(); ctx.ellipse(side * 6, 6, 46, 16, 0, 0, Math.PI * 2); ctx.fill();

            // 斧劈皴奇岩支柱底座（无闭合黑框！不规则层叠风蚀岩墩 + 迎光/背阴水彩过渡 + 雪岭积雪岩沿）
            const hPier = isSnow ? 132 : (isSpine ? 98 : 112);
            const pierG = ctx.createLinearGradient(-44, -hPier, 44, 10);
            if (sil) {
              pierG.addColorStop(0, DOMAIN_INK);
              pierG.addColorStop(1, DOMAIN_INK);
            } else if (isSnow) {
              pierG.addColorStop(0, '#9cb2c2');
              pierG.addColorStop(0.52, '#62788a');
              pierG.addColorStop(1, '#364656');
            } else if (isSpine) {
              pierG.addColorStop(0, '#a87452');
              pierG.addColorStop(0.52, '#784c32');
              pierG.addColorStop(1, '#442a1c');
            } else {
              pierG.addColorStop(0, '#cf7d52');
              pierG.addColorStop(0.52, '#9e4e30');
              pierG.addColorStop(1, '#58291a');
            }
            ctx.fillStyle = pierG;
            ctx.beginPath();
            ctx.moveTo(-46, 8);
            ctx.lineTo(-40, -hPier * 0.34);
            ctx.lineTo(-32 - side * 4, -hPier * 0.68);
            ctx.lineTo(-26 - side * 8, -hPier);
            ctx.lineTo(26 - side * 6, -hPier);
            ctx.lineTo(36, -hPier * 0.56);
            ctx.lineTo(46, -hPier * 0.20);
            ctx.lineTo(44, 10);
            ctx.closePath();
            ctx.fill();

            if (!sil) {
              ctx.save();
              ctx.clip();
              // 斧劈斜皴暗面与沉积岩纹
              ctx.fillStyle = isSnow ? 'rgba(30, 42, 54, 0.36)' : 'rgba(42, 20, 12, 0.34)';
              ctx.beginPath();
              ctx.moveTo(4, 10); ctx.lineTo(10, -hPier); ctx.lineTo(48, -hPier); ctx.lineTo(48, 10);
              ctx.closePath(); ctx.fill();
              ctx.strokeStyle = isSnow ? 'rgba(28, 40, 52, 0.32)' : 'rgba(38, 18, 10, 0.36)';
              ctx.lineWidth = 1.6;
              for (let k = 1; k <= 4; k++) {
                const ry = -hPier * (k * 0.20);
                ctx.beginPath(); ctx.moveTo(-42, ry); ctx.quadraticCurveTo(0, ry + 5, 42, ry - 2); ctx.stroke();
              }
              if (isSnow) {
                ctx.fillStyle = 'rgba(236, 246, 254, 0.78)';
                ctx.beginPath(); ctx.ellipse(-18, -hPier * 0.36, 22, 6.5, -0.15, 0, Math.PI * 2); ctx.fill();
              }
              ctx.restore();
            }
            ctx.restore();
          },
        });
      }
    }
  }

  /** 凌空奇观顶层（绘于角色层之上：真正实现从百丈天然石拱与双峰冰檐下方穿过！） */
  function drawOverheadLayer(ctx, { viewRect, time = 0, windGust = 1.0, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    const sway = Math.sin(time * 2.8) * 7 * clamp(windGust, 0.6, 2.2);

    ctx.save();
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (w.kind === 'waterfall_grotto') continue;
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 380 || w.x > viewRect.x2 + 380 || sy < viewRect.y1 - 340 || sy > viewRect.y2 + 340) continue;

      const spH = w.spanHalf || 136;
      ctx.save();
      ctx.translate(w.x, sy);
      ctx.globalAlpha = w.overheadAlpha;

      if (w.kind === 'danxia_arch') {
        // 1. 红霞天门：宋画斧劈不规则风蚀丹霞巨拱（锯齿岩脊 + 矿物渐变 + 暗拱腹，彻底告别彩虹桥贴片！）
        const ag = ctx.createLinearGradient(-spH, -182, spH, -88);
        if (sil) {
          ag.addColorStop(0, DOMAIN_INK);
          ag.addColorStop(1, DOMAIN_INK);
        } else {
          ag.addColorStop(0, '#d88858');
          ag.addColorStop(0.48, '#ae5836');
          ag.addColorStop(1, '#68301e');
        }
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(-spH - 24, -104);
        ctx.lineTo(-spH * 0.72, -148);
        ctx.lineTo(-spH * 0.36, -178);
        ctx.lineTo(-10, -168);
        ctx.lineTo(spH * 0.32, -184);
        ctx.lineTo(spH * 0.74, -152);
        ctx.lineTo(spH + 24, -102);
        ctx.lineTo(spH - 18, -90);
        ctx.quadraticCurveTo(spH * 0.42, -138, 0, -132);
        ctx.quadraticCurveTo(-spH * 0.42, -138, -spH + 18, -90);
        ctx.closePath();
        ctx.fill();

        if (!sil) {
          ctx.save();
          ctx.clip();
          // 拱腹浓墨暗影与斧劈岩缝
          ctx.strokeStyle = 'rgba(46, 20, 12, 0.56)'; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.moveTo(-spH + 14, -90); ctx.quadraticCurveTo(0, -134, spH - 14, -90); ctx.stroke();
          ctx.strokeStyle = 'rgba(248, 212, 156, 0.48)'; ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.moveTo(-spH * 0.72, -148); ctx.lineTo(-spH * 0.36, -176); ctx.lineTo(-10, -166); ctx.lineTo(spH * 0.32, -182); ctx.stroke();
          ctx.restore();

          // 拱顶垂挂两缕迎风绯红旧布幡
          ctx.strokeStyle = 'rgba(168, 42, 32, 0.88)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
          for (const rx of [-36, 28]) {
            ctx.beginPath();
            ctx.moveTo(rx, -130);
            ctx.quadraticCurveTo(rx + sway * 0.7, -110, rx + sway * 1.35, -88);
            ctx.stroke();
          }
        }
      } else if (w.kind === 'twin_spires') {
        // 2. 双峰锁雪：嶙峋锯齿雪刃双峰（多棱斧劈山体 + 厚实流雪峰帽，告别灰蓝硬边三角！）
        for (const side of [-1, 1]) {
          const sx = side * spH;
          const tipX = side * (spH - 26);
          const tipY = -w.spireH - 14;
          const pg = ctx.createLinearGradient(sx - 40, tipY, sx + 40, -108);
          if (sil) {
            pg.addColorStop(0, DOMAIN_INK);
            pg.addColorStop(1, DOMAIN_INK);
          } else {
            pg.addColorStop(0, '#9eb6c8');
            pg.addColorStop(0.55, '#62788a');
            pg.addColorStop(1, '#384a5a');
          }
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(sx - 38, -114);
          ctx.lineTo(sx - 24, -158);
          ctx.lineTo(tipX - side * 10, tipY + 26);
          ctx.lineTo(tipX, tipY);
          ctx.lineTo(tipX + side * 14, tipY + 34);
          ctx.lineTo(sx + 28, -152);
          ctx.lineTo(sx + 38, -114);
          ctx.closePath();
          ctx.fill();
          if (!sil) {
            // 背阴斧劈峰面 + 素白流雪峰帽
            ctx.fillStyle = 'rgba(28, 40, 52, 0.34)';
            ctx.beginPath();
            ctx.moveTo(tipX, tipY); ctx.lineTo(tipX + side * 14, tipY + 34); ctx.lineTo(sx + 38, -114); ctx.lineTo(sx + 4, -114);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(240, 248, 255, 0.92)';
            ctx.beginPath();
            ctx.moveTo(tipX - 20, tipY + 52);
            ctx.lineTo(tipX - 8, tipY + 22);
            ctx.lineTo(tipX, tipY);
            ctx.lineTo(tipX + 14, tipY + 36);
            ctx.lineTo(tipX + 20, tipY + 54);
            ctx.quadraticCurveTo(tipX + 4, tipY + 36, tipX - 6, tipY + 46);
            ctx.quadraticCurveTo(tipX - 14, tipY + 40, tipX - 20, tipY + 52);
            ctx.closePath(); ctx.fill();
          }
        }
        // 双峰之间悬挑风雪经幡绳
        if (!sil) {
          ctx.strokeStyle = 'rgba(46, 52, 58, 0.72)'; ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-spH + 22, -162);
          ctx.quadraticCurveTo(0, -138 + sway * 0.4, spH - 22, -162);
          ctx.stroke();
          for (let f = -3; f <= 3; f++) {
            const fx = f * 26;
            const fy = -146 + Math.abs(f) * -2.8 + sway * 0.25;
            ctx.fillStyle = f % 2 === 0 ? 'rgba(226, 240, 248, 0.90)' : 'rgba(176, 44, 34, 0.88)';
            ctx.beginPath();
            ctx.moveTo(fx - 4, fy); ctx.lineTo(fx + 4, fy); ctx.lineTo(fx + sway * 0.55, fy + 16);
            ctx.closePath(); ctx.fill();
          }
        }
      } else if (w.kind === 'dragon_spine') {
        // 3. 赤崖断龙骨：错落嶙峋的风蚀巨岩脊肋（尖锐折脊骨节 + 焦赭渐变，与红霞天门彻底区分！）
        for (let r = -1; r <= 1; r++) {
          const ox = r * 36;
          const hArch = 146 + (r === 0 ? 22 : -10);
          const dg = ctx.createLinearGradient(-spH, -hArch - 24, spH, -80);
          dg.addColorStop(0, sil ? DOMAIN_INK : '#c2865a');
          dg.addColorStop(0.5, sil ? DOMAIN_INK : '#8c5638');
          dg.addColorStop(1, sil ? DOMAIN_INK : '#4c2c1c');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.moveTo(-spH + 4 + ox * 0.35, -86);
          ctx.quadraticCurveTo(-spH * 0.35 + ox * 0.4, -hArch - 18, ox * 0.5, -hArch - 26);
          ctx.lineTo(ox * 0.5 + 14, -hArch - 12);
          ctx.quadraticCurveTo(spH * 0.42 + ox * 0.4, -hArch - 14, spH - 4 + ox * 0.35, -86);
          ctx.lineTo(spH - 18 + ox * 0.35, -82);
          ctx.quadraticCurveTo(ox * 0.5, -hArch + 8, -spH + 18 + ox * 0.35, -82);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    wonders,
    countDiscovered,
    update,
    drawGroundLayer,
    collectBaseDrawables,
    drawOverheadLayer,
  };
}
