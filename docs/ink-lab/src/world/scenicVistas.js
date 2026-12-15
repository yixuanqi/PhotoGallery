// 阶段一 · 8 处无战斗「江湖绝景台」与「静坐入画」观景系统
// 零新增快捷键：靠近绝景台按 E 静坐入画（或在营火选择「小憩观景」），自动淡隐 HUD、缓推全景镜头、缓缓回气；
// 任意轻推 WASD / 按 E / Space / Esc 立刻丝滑起身归位。

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const INK_LINE = '#1b140f';
const DOMAIN_INK = '#110f0d';

export const SCENIC_VISTA_SPECS = Object.freeze([
  {
    id: 'vista_plateau_pine',
    factKey: 'vista_seen_plateau_pine',
    name: '丹霞孤松云崖',
    regionId: 'plateau',
    style: 'pine_stone',
    x: 9650,
    y: 10260,
    lookDirX: -0.22,
    lookDirY: 0.96,
    verse: ['孤松悬赤壁，云海落平川。', '暂歇收锋处，风声满旧关。'],
  },
  {
    id: 'vista_plateau_north',
    factKey: 'vista_seen_plateau_north',
    name: '云崖望雪古琴石',
    regionId: 'plateau',
    style: 'guqin_cliff',
    x: 11220,
    y: 8480,
    lookDirX: 0.18,
    lookDirY: -0.98,
    verse: ['断弦留古案，北望雪千重。', '谁在残碑下，独听万里风。'],
  },
  {
    id: 'vista_west_sunset',
    factKey: 'vista_seen_west_sunset',
    name: '西风赤霞招风岩',
    regionId: 'west_pass',
    style: 'desert_bell',
    x: 5250,
    y: 8920,
    lookDirX: -0.82,
    lookDirY: -0.57,
    verse: ['赤沙浮远柱，暮色压孤铃。', '一骑无归处，长河映晚晴。'],
  },
  {
    id: 'vista_north_pavilion',
    factKey: 'vista_seen_north_pavilion',
    name: '霜岭听雪断亭',
    regionId: 'north_snow',
    style: 'snow_pavilion',
    x: 15950,
    y: 3920,
    lookDirX: 0.12,
    lookDirY: -0.99,
    verse: ['残亭承素雪，寒灯照孤峰。', '天地皆澄寂，何须问旧踪。'],
  },
  {
    id: 'vista_north_sword',
    factKey: 'vista_seen_north_sword',
    name: '绝壁望剑松台',
    regionId: 'north_snow',
    style: 'pine_stone',
    x: 23450,
    y: 5020,
    lookDirX: 0.72,
    lookDirY: -0.68,
    verse: ['雪松临万仞，剑意冷苍穹。', '一念霜风歇，浮云过眼中。'],
  },
  {
    id: 'vista_south_reed',
    factKey: 'vista_seen_south_reed',
    name: '古渡听苇观澜石',
    regionId: 'south_river',
    style: 'reed_dock',
    x: 10250,
    y: 14650,
    lookDirX: 0.76,
    lookDirY: 0.64,
    verse: ['芦花摇浅水，白鹭过荒洲。', '若得干戈息，扁舟任去留。'],
  },
  {
    id: 'vista_east_ridge',
    factKey: 'vista_seen_east_ridge',
    name: '东关焦崖望烟石',
    regionId: 'east_road',
    style: 'ember_ridge',
    x: 16650,
    y: 8680,
    lookDirX: 0.94,
    lookDirY: -0.34,
    verse: ['东眺烽烟阔，孤崖草木深。', '凉州城阙远，且拭手中襟。'],
  },
  {
    id: 'vista_citadel_stairs',
    factKey: 'vista_seen_citadel_stairs',
    name: '玄石松泉望阙台',
    regionId: 'citadel_stairs',
    style: 'spring_rock',
    x: 26080,
    y: 8450,
    lookDirX: 0.92,
    lookDirY: 0.38,
    verse: ['石泉鸣竹影，黑阙隐云端。', '此去终须决，先偷半刻闲。'],
  },
]);

function drawPineCanopy(ctx, x, y, rx, ry, sil, snowTint = false) {
  ctx.fillStyle = sil ? DOMAIN_INK : (snowTint ? '#344845' : '#2d3f34');
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!sil) {
    ctx.fillStyle = snowTint ? 'rgba(232, 244, 250, 0.72)' : 'rgba(98, 126, 92, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.14, y - ry * 0.24, rx * 0.68, ry * 0.48, -0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createScenicVistasSystem({ heightCache, spriteBank = null }) {
  const vistas = SCENIC_VISTA_SPECS.map((sp) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
    discovered: false,
  }));

  function getNearestVista(hero, maxDist = 112) {
    if (!hero) return null;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < vistas.length; i++) {
      const v = vistas[i];
      const d = Math.hypot(hero.x - v.x, hero.y - v.y);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  function countDiscovered(worldFacts) {
    let n = 0;
    for (let i = 0; i < vistas.length; i++) {
      const v = vistas[i];
      if (v.discovered || (worldFacts && worldFacts.has(v.factKey))) n += 1;
    }
    return n;
  }

  function collectDrawables(drawQueue, { hero, viewRect, time, worldFacts = null, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const propSil = silhouetteOnly || isDomain;

    for (let i = 0; i < vistas.length; i++) {
      const v = vistas[i];
      if (!v.discovered && worldFacts && worldFacts.has(v.factKey)) v.discovered = true;
      const sy = v.y - v.terrainZ * CLIFF_H;
      if (v.x < viewRect.x1 - 240 || v.x > viewRect.x2 + 240 || sy < viewRect.y1 - 240 || sy > viewRect.y2 + 240) continue;

      const sway = Math.sin(time * 2.1 + i * 1.7) * 4.2;
      const isSnow = v.regionId === 'north_snow';

      drawQueue.push({
        y: v.y - 6,
        draw: (ctx) => {
          ctx.save();
          if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(v.x, sy);

          // 柔羽青石基座暗影
          if (!propSil) {
            const bg = ctx.createRadialGradient(0, 2, 10, 0, 2, 68);
            bg.addColorStop(0, 'rgba(34, 26, 20, 0.24)');
            bg.addColorStop(1, 'rgba(34, 26, 20, 0)');
            ctx.save();
            ctx.scale(1, 0.44);
            ctx.fillStyle = bg;
            ctx.beginPath(); ctx.arc(0, 4, 68, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }

          if (v.style === 'pine_stone' || v.style === 'guqin_cliff') {
            // 苍劲悬崖孤松（偏左后方，留出右前石座给侠客入画静坐）
            ctx.strokeStyle = INK_LINE;
            ctx.lineWidth = 7.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-36, 4);
            ctx.quadraticCurveTo(-48, -42, -26 + sway * 0.25, -86);
            ctx.quadraticCurveTo(-4 + sway * 0.4, -104, 28 + sway * 0.65, -96);
            ctx.stroke();
            if (!propSil) {
              ctx.strokeStyle = '#5c4634';
              ctx.lineWidth = 4.2;
              ctx.beginPath();
              ctx.moveTo(-36, 4);
              ctx.quadraticCurveTo(-48, -42, -26 + sway * 0.25, -86);
              ctx.quadraticCurveTo(-4 + sway * 0.4, -104, 28 + sway * 0.65, -96);
              ctx.stroke();
            }
            drawPineCanopy(ctx, -32 + sway * 0.4, -84, 34, 14, propSil, isSnow);
            drawPineCanopy(ctx, 2 + sway * 0.55, -102, 42, 16, propSil, isSnow);
            drawPineCanopy(ctx, 34 + sway * 0.7, -94, 28, 12, propSil, isSnow);

            // 悬垂青铜风铃（微风轻晃）
            const bellX = 24 + sway * 0.85;
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(22 + sway * 0.6, -86); ctx.lineTo(bellX, -66); ctx.stroke();
            ctx.fillStyle = propSil ? DOMAIN_INK : '#c89e52';
            ctx.beginPath(); ctx.moveTo(bellX - 3.5, -60); ctx.lineTo(bellX + 3.5, -60); ctx.lineTo(bellX + 2, -67); ctx.lineTo(bellX - 2, -67); ctx.closePath();
            ctx.fill(); ctx.stroke();
            if (!propSil) {
              ctx.strokeStyle = '#b42f24'; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.moveTo(bellX, -60); ctx.quadraticCurveTo(bellX + sway * 1.1, -50, bellX + sway * 1.5, -42); ctx.stroke();
            }

            // 青石观景蒲团石座 / 古琴石案
            ctx.fillStyle = propSil ? DOMAIN_INK : '#746a5e';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(2, 2, 26, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            if (v.style === 'guqin_cliff') {
              ctx.fillStyle = propSil ? DOMAIN_INK : '#5e554c';
              ctx.fillRect(28, -16, 36, 16); ctx.strokeRect(28, -16, 36, 16);
              if (!propSil) {
                // 七弦古琴
                ctx.fillStyle = '#382218';
                ctx.fillRect(30, -20, 32, 5); ctx.strokeRect(30, -20, 32, 5);
                ctx.strokeStyle = '#ebd7a8'; ctx.lineWidth = 0.8;
                ctx.beginPath(); ctx.moveTo(32, -18); ctx.lineTo(60, -18); ctx.stroke();
              }
            }
          } else if (v.style === 'snow_pavilion' || v.style === 'ember_ridge') {
            const snowRoof = v.style === 'snow_pavilion';
            if (snowRoof && !propSil && spriteBank && spriteBank.getSnowPavilion) {
              const spPine = spriteBank.getSnowPine?.(0);
              const spPine2 = spriteBank.getSnowPine?.(1);
              const spRock = spriteBank.getSnowRock?.(0);
              const spPav = spriteBank.getSnowPavilion();
              if (spPine && spPine.canvas) {
                ctx.save(); ctx.translate(-155, -26); ctx.scale(0.86, 0.86);
                ctx.drawImage(spPine.canvas, -spPine.ax, -spPine.ay); ctx.restore();
              }
              if (spPine2 && spPine2.canvas) {
                ctx.save(); ctx.translate(162, -14); ctx.scale(0.82, 0.82);
                ctx.drawImage(spPine2.canvas, -spPine2.ax, -spPine2.ay); ctx.restore();
              }
              if (spRock && spRock.canvas) {
                ctx.save(); ctx.translate(-108, 36); ctx.scale(0.76, 0.76);
                ctx.drawImage(spRock.canvas, -spRock.ax, -spRock.ay); ctx.restore();
                ctx.save(); ctx.translate(118, 42); ctx.scale(-0.72, 0.72);
                ctx.drawImage(spRock.canvas, -spRock.ax, -spRock.ay); ctx.restore();
              }
              if (spPav && spPav.canvas) {
                ctx.drawImage(spPav.canvas, -spPav.ax, -spPav.ay);
                // 亭檐暖黄寒灯
                const g = ctx.createRadialGradient(-30, -58, 2, -30, -58, 36);
                g.addColorStop(0, 'rgba(255, 206, 118, 0.56)');
                g.addColorStop(1, 'rgba(255, 160, 64, 0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(-30, -58, 36, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#f4b450';
                ctx.beginPath(); ctx.ellipse(-30, -58, 4.8, 6.8, 0, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
                return;
              }
            }
            // 观景断檐石亭
            ctx.fillStyle = propSil ? DOMAIN_INK : (snowRoof ? '#848e94' : '#6c5f52');
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(0, 4, 46, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            // 双石柱
            ctx.fillStyle = propSil ? DOMAIN_INK : '#544a42';
            ctx.fillRect(-34, -76, 8, 76); ctx.strokeRect(-34, -76, 8, 76);
            ctx.fillRect(26, -76, 8, 76); ctx.strokeRect(26, -76, 8, 76);
            // 翘角飞檐单亭顶
            ctx.fillStyle = propSil ? DOMAIN_INK : (snowRoof ? '#323c42' : '#2a221c');
            ctx.beginPath();
            ctx.moveTo(-58, -72);
            ctx.quadraticCurveTo(0, -112, 58, -72);
            ctx.lineTo(42, -66);
            ctx.lineTo(-42, -66);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            if (snowRoof && !propSil) {
              ctx.fillStyle = 'rgba(238, 246, 252, 0.84)';
              ctx.beginPath();
              ctx.moveTo(-52, -74); ctx.quadraticCurveTo(0, -110, 52, -74);
              ctx.quadraticCurveTo(0, -94, -52, -74); ctx.closePath(); ctx.fill();
            }
            // 暖灯一盏
            if (!propSil) {
              const g = ctx.createRadialGradient(-28, -56, 2, -28, -56, 30);
              g.addColorStop(0, 'rgba(255, 206, 118, 0.52)');
              g.addColorStop(1, 'rgba(255, 160, 64, 0)');
              ctx.fillStyle = g;
              ctx.beginPath(); ctx.arc(-28, -56, 30, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#f2ae4c';
              ctx.beginPath(); ctx.ellipse(-28, -56, 4.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
            }
          } else if (v.style === 'reed_dock') {
            // 古渡枯木观澜石 + 垂苇渔灯
            ctx.fillStyle = propSil ? DOMAIN_INK : '#6f6659';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-34, 8); ctx.lineTo(-28, -10); ctx.lineTo(26, -8); ctx.lineTo(36, 8); ctx.closePath();
            ctx.fill(); ctx.stroke();
            // 挑竿渔灯
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.moveTo(-26, -4); ctx.quadraticCurveTo(-34, -46, -18, -68); ctx.stroke();
            if (!propSil) {
              const lx = -16 + sway * 0.6;
              const g = ctx.createRadialGradient(lx, -54, 2, lx, -54, 34);
              g.addColorStop(0, 'rgba(255, 212, 126, 0.56)');
              g.addColorStop(1, 'rgba(255, 168, 72, 0)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, -54, 34, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#f4b856'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.ellipse(lx, -54, 4.5, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
          } else if (v.style === 'spring_rock') {
            // 山涧清泉石池 + 摇曳墨竹
            if (!propSil) {
              const wg = ctx.createRadialGradient(-22, 0, 4, -22, 0, 34);
              wg.addColorStop(0, 'rgba(138, 198, 206, 0.68)');
              wg.addColorStop(0.75, 'rgba(84, 142, 152, 0.42)');
              wg.addColorStop(1, 'rgba(84, 142, 152, 0)');
              ctx.save(); ctx.scale(1, 0.48);
              ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(-22, 0, 34, 0, Math.PI * 2); ctx.fill();
              ctx.restore();
              // 水波微纹
              const rp = (time * 0.55 + i) % 1;
              ctx.strokeStyle = `rgba(232, 248, 250, ${((1 - rp) * 0.55).toFixed(3)})`;
              ctx.lineWidth = 1.2;
              ctx.beginPath(); ctx.ellipse(-22, 0, 6 + rp * 20, 2.5 + rp * 8, 0, 0, Math.PI * 2); ctx.stroke();
            }
            // 青竹三竿
            ctx.strokeStyle = propSil ? DOMAIN_INK : '#3e5c42';
            ctx.lineWidth = 2.6;
            for (let b = 0; b < 3; b++) {
              const bx = 24 + b * 9;
              const bh = 68 + b * 12;
              ctx.beginPath();
              ctx.moveTo(bx, 2);
              ctx.quadraticCurveTo(bx + sway * 0.4, -bh * 0.55, bx + 6 + sway, -bh);
              ctx.stroke();
            }
            ctx.fillStyle = propSil ? DOMAIN_INK : '#6d665c';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.ellipse(4, 4, 20, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          } else {
            // desert_bell: 斧劈皴招风奇岩 + 迎风朱砂经幡（彻底废除平面五边形与椭圆石座！）
            const rkSp = spriteBank ? spriteBank.getRock(2) : null;
            if (!propSil && rkSp && rkSp.canvas) {
              ctx.save();
              ctx.translate(-12, 4);
              ctx.scale(0.95, 0.95);
              ctx.drawImage(rkSp.canvas, -rkSp.ax, -rkSp.ay);
              ctx.restore();
            } else {
              ctx.fillStyle = DOMAIN_INK;
              ctx.beginPath(); ctx.moveTo(-42, 6); ctx.lineTo(-14, -66); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
            }
            // 斜插竹竿与破旧绯红长幡（柔墨无硬框）
            ctx.strokeStyle = 'rgba(34, 24, 18, 0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(-18, -56); ctx.lineTo(-14, -104); ctx.stroke();
            if (!propSil) {
              ctx.fillStyle = 'rgba(178, 52, 38, 0.84)';
              ctx.beginPath();
              ctx.moveTo(-14, -101);
              ctx.quadraticCurveTo(4 + sway * 0.8, -96, 26 + sway * 1.4, -88);
              ctx.quadraticCurveTo(10 + sway * 1.1, -84, -15, -88);
              ctx.closePath(); ctx.fill();
            }
          }

          // 未初访时的极淡暖金微尘指引（克制雅致，不破坏自然画卷）
          if (!v.discovered && !propSil) {
            const p = 0.5 + 0.5 * Math.sin(time * 3.0 + i);
            ctx.fillStyle = `rgba(246, 214, 134, ${(0.45 + p * 0.4).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(2, -26 - p * 8, 2.4, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        },
      });
    }
  }

  /** 静坐入画期间在画卷右下角绘制淡雅水墨竖排/横排诗意落款（零黑框遮挡风景） */
  function drawScenicRestOverlay(ctx, scenicRest, { viewW, viewH, time, isTouch = false }) {
    if (!scenicRest || scenicRest.blend <= 0.02 || !Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW < 64) return;
    const b = clamp(scenicRest.blend, 0, 1);
    const v = scenicRest.vista;

    ctx.save();
    // 极轻的上下电影画幅微墨边（仅 26 px，烘托卷轴仪式感）
    const barH = Math.round(28 * b);
    ctx.fillStyle = `rgba(18, 14, 10, ${(0.52 * b).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, barH);
    ctx.fillRect(0, viewH - barH, viewW, barH);

    // 左下角淡墨诗意落款 + 朱砂小印
    const padX = 44;
    const baseY = viewH - barH - 36;
    ctx.globalAlpha = b * 0.94;

    // 小朱印
    ctx.fillStyle = 'rgba(176, 42, 32, 0.88)';
    ctx.beginPath(); ctx.roundRect(padX, baseY - 46, 22, 22, 3); ctx.fill();
    ctx.fillStyle = '#fae8c8';
    ctx.font = 'bold 12px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.fillText('景', padX + 11, baseY - 30.5);

    // 绝景题名
    ctx.textAlign = 'left';
    ctx.font = 'bold 21px "Songti SC", "STSong", serif';
    ctx.strokeStyle = 'rgba(16, 12, 9, 0.78)';
    ctx.lineWidth = 3.8;
    const titleStr = v ? v.name : '山河小憩';
    ctx.strokeText(titleStr, padX + 32, baseY - 28);
    ctx.fillStyle = '#f8e6be';
    ctx.fillText(titleStr, padX + 32, baseY - 28);

    // 诗句两行
    const lines = (v && v.verse) || ['风息云卷，且听山河。'];
    ctx.font = '13.5px "Songti SC", "STSong", serif';
    ctx.lineWidth = 2.6;
    for (let k = 0; k < lines.length; k++) {
      const ly = baseY - 2 + k * 21;
      ctx.strokeText(lines[k], padX + 32, ly);
      ctx.fillStyle = '#e6d2aa';
      ctx.fillText(lines[k], padX + 32, ly);
    }

    // 右下角极克制起身提示
    const hintPulse = 0.55 + 0.25 * Math.sin(time * 2.4);
    ctx.globalAlpha = b * hintPulse;
    ctx.textAlign = 'right';
    ctx.font = '12px "Songti SC", "STSong", serif';
    ctx.fillStyle = '#d8c39a';
    ctx.fillText(isTouch ? '静坐回气中 · 轻触画面起身' : '静坐回气中 · 轻动方向键或按 E 起身', viewW - 36, viewH - barH - 14);
    ctx.restore();
  }

  return {
    vistas,
    getNearestVista,
    countDiscovered,
    collectDrawables,
    drawScenicRestOverlay,
  };
}
