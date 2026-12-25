// 地形纵深优化 · 手绘水墨悬崖垂直尺度锚点（流沙细瀑 / 山涧飞瀑 / 雪崖飞雪瀑）
// 1) 启动时自动沿 sp.x 扫描高度场精确锁定「真实崖唇 (topSy)」与「真实崖脚 (botSy)」，绝不浮在平地上或戳出崖底；
// 2) 彻底废除硬边几何梯形色块，改用柔和羽化水墨丝带、动态下坠细流、飘散雾粒与崖底水沫云团，与手绘地形自然融合！

import { clamp } from '../core/math.js';
import { paintCascadeRock } from '../render/wildInk.js';
import { paintFallingWater } from '../render/terrainInk.js';
import { CLIFF_H, WATERFALL_PASSAGES } from '../terrain/continentSpec.js';

const CASCADE_SPECS = Object.freeze([
  // 丹霞孤台四向绝壁流沙细瀑 & 东南崖山泉飞瀑
  { id: 'cas_plat_sw_sand',  kind: 'sand',  x: 9750,  y: 10760, w: 20 },
  { id: 'cas_plat_s_sand',   kind: 'sand',  x: 11100, y: 11196, w: 24 },
  { id: 'cas_plat_se_water', kind: 'water', x: 12450, y: 11148, w: 26 },
  { id: 'cas_plat_e_sand',   kind: 'sand',  x: 13850, y: 10044, w: 18 },
  // 西风沙口丹霞岩柱流沙细瀑
  { id: 'cas_wp_mesa_n',     kind: 'sand',  x: 5650,  y: 8566,  w: 20 },
  { id: 'cas_wp_mesa_s',     kind: 'sand',  x: 6150,  y: 11368, w: 22 },
  // 北域雪岭双层错台飞雪瀑（自动贴合上层 L2.0->L1.5 与下层 L1.5->L1.0 真实崖缘）
  { id: 'cas_ns_west_snow',     kind: 'snow', x: 16200, y: 4994, w: 24 },
  { id: 'cas_ns_west_snow_low', kind: 'snow', x: 16230, y: 5255, w: 24 },
  { id: 'cas_ns_mid_snow',      kind: 'snow', x: 19600, y: 5074, w: 24 },
  { id: 'cas_ns_mid_snow_low',  kind: 'snow', x: 19630, y: 5330, w: 24 },
  // 南河谷北岸高崖山涧飞瀑
  { id: 'cas_sr_mid_water',  kind: 'water', x: 15800, y: 12280, w: 30 },
  { id: 'cas_sr_east_water', kind: 'water', x: 21400, y: 11976, w: 24 },
]);

/** 沿给定 X 扫描 [y - 60, y + 110]，自动锁定真实南向陡崖的崖唇与崖脚世界坐标 */
function snapCascadeToCliff(x, hintY, heightCache, isGrand = false) {
  let rimY = null;
  let footY = null;
  let peakSlope = 0;
  let peakY = hintY;
  const scanUp = isGrand ? 220 : 56;
  const scanDn = isGrand ? 340 : 116;
  for (let wy = hintY - scanUp; wy <= hintY + scanDn; wy += 4) {
    const g = heightCache.sampleGrad(x, wy);
    const sl = Math.hypot(g.dx, g.dy);
    if (g.dy < -0.008 && sl > peakSlope) {
      peakSlope = sl;
      peakY = wy;
    }
  }
  if (peakSlope < 0.012) return null;

  // 从最陡中段向北寻崖唇、向南寻崖脚
  const rimLim = isGrand ? 220 : 64;
  const footLim = isGrand ? 280 : 72;
  rimY = peakY;
  for (let wy = peakY; wy >= peakY - rimLim; wy -= 2) {
    const g = heightCache.sampleGrad(x, wy);
    if (g.dy > -0.007 || Math.hypot(g.dx, g.dy) < 0.012) {
      rimY = isGrand ? (wy - 4) : (wy + 2);
      break;
    }
  }
  footY = peakY;
  for (let wy = peakY; wy <= peakY + footLim; wy += 2) {
    const g = heightCache.sampleGrad(x, wy);
    if (g.dy > -0.006 || Math.hypot(g.dx, g.dy) < 0.011) {
      footY = isGrand ? (wy + 4) : wy;
      break;
    }
  }

  const zTop = heightCache.sampleZ(x, rimY);
  const zBot = heightCache.sampleZ(x, footY);
  const dropZ = zTop - zBot;
  if (dropZ < 0.34) return null;

  const topSy = rimY - zTop * CLIFF_H;
  const botSy = footY - zBot * CLIFF_H;
  const dropPx = botSy - topSy;
  if (dropPx < 42) return null;
  return { rimY, footY, zTop, zBot, topSy, botSy, dropPx };
}

export function createCliffCascadesSystem({ heightCache }) {
  const allSpecs = [
    ...CASCADE_SPECS,
    ...WATERFALL_PASSAGES.map((wf) => ({
      id: wf.id,
      kind: 'water',
      x: wf.cascadeX,
      y: wf.cascadeY,
      w: wf.cascadeW,
      isGrand: true,
    })),
  ];
  const cascades = [];
  for (let i = 0; i < allSpecs.length; i++) {
    const sp = allSpecs[i];
    const snapped = snapCascadeToCliff(sp.x, sp.y, heightCache, Boolean(sp.isGrand));
    if (!snapped) continue;
    cascades.push({
      ...sp,
      ...snapped,
      phase: i * 1.73,
    });
  }

  function render(ctx, { viewRect, time = 0, windGust = 1.0, weatherState = null, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    const rainBoost = weatherState ? (1 + (weatherState.rainIntensity || 0) * 0.45) : 1;
    const windShift = (weatherState ? weatherState.windDirX : -1) * clamp(windGust, 0.5, 2.2) * 4.5;

    ctx.save();
    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const cullPad = c.isGrand ? 360 : 120;
      if (c.x < viewRect.x1 - cullPad || c.x > viewRect.x2 + cullPad || c.botSy < viewRect.y1 - 180 || c.topSy > viewRect.y2 + 180) {
        continue;
      }
      const isWater = c.kind === 'water';
      const isSnow = c.kind === 'snow';
      const w = c.w * (isWater ? rainBoost : 1.0);
      const topY = c.topSy;
      const botY = c.botSy;
      const h = c.dropPx;
      if (!Number.isFinite(c.x) || !Number.isFinite(topY) || !Number.isFinite(botY) || h < 28) continue;

      // 0. 百丈落日巨瀑专属：宋元山水「多股分流 · 怪石分瀑 · 腾雾碧潭」水墨精绘（彻底废除扁平蓝梯形贴纸！）
      if (c.isGrand) {
        ctx.save();
        // A) 瀑底深碧回水潭面（柔和石青翡翠渐变 + 潭缘翻滚白沫，消除生硬截断感）
        const poolY = botY + 18;
        const poolG = ctx.createRadialGradient(c.x + windShift, poolY, w * 0.14, c.x + windShift, poolY, w * 1.15);
        poolG.addColorStop(0, 'rgba(216, 248, 246, 0.58)');
        poolG.addColorStop(0.32, 'rgba(66, 168, 162, 0.52)');
        poolG.addColorStop(0.68, 'rgba(34, 114, 118, 0.36)');
        poolG.addColorStop(1, 'rgba(24, 86, 92, 0)');
        ctx.save();
        ctx.translate(c.x + windShift, poolY);
        ctx.scale(1.22, 0.42);
        ctx.fillStyle = poolG;
        ctx.beginPath(); ctx.arc(0, 0, w * 1.15, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // B) 瀑口上游急流加速白练（河水翻卷越崖前的急湍弧纹，让河道与飞瀑浑然一体！）
        for (let up = 0; up < 9; up++) {
          const lane = (up / 8 - 0.5) * 0.86;
          const upPh = (time * 1.35 + up * 0.19) % 1;
          const ux = c.x + lane * w * 0.84;
          const uy1 = topY - 46 + upPh * 32;
          const uy2 = Math.min(topY + 6, uy1 + 22);
          const ua = Math.sin(upPh * Math.PI) * 0.56;
          ctx.strokeStyle = `rgba(232, 250, 252, ${ua.toFixed(3)})`;
          ctx.lineWidth = 1.1 + (up % 3) * .46;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ux, uy1);
          ctx.quadraticCurveTo(ux + Math.sin(time * 3 + up) * 3, (uy1 + uy2) * 0.5, ux + lane * 4, uy2);
          ctx.stroke();
        }

        // C) 4 股宽窄参差的有机主水股（中间被暗湿青苔崖石劈开，呈现真实国画“石分瀑流”！）
        const chutes = [
          { off: -0.34, width: 0.24, dropOff: 4,  speed: 1.55 },
          { off: -0.10, width: 0.28, dropOff: -3, speed: 1.78 },
          { off:  0.15, width: 0.26, dropOff: 2,  speed: 1.66 },
          { off:  0.37, width: 0.20, dropOff: 7,  speed: 1.48 },
        ];
        for (let ci = 0; ci < chutes.length; ci++) {
          const ch = chutes[ci];
          const cx0 = c.x + ch.off * w;
          const cw = ch.width * w;
          const ty = topY + ch.dropOff;
          const by = botY + 8 + (ci % 2) * 5;

          // 每股水帘的柔羽墨青暗影底 + 宣白水芯（两侧横向渐变归零，零硬边！）
          const hGrad = ctx.createLinearGradient(cx0 - cw * 0.65, ty, cx0 + cw * 0.65 + windShift, ty);
          hGrad.addColorStop(0, 'rgba(92, 168, 174, 0)');
          hGrad.addColorStop(0.22, 'rgba(138, 212, 218, 0.54)');
          hGrad.addColorStop(0.50, 'rgba(236, 252, 255, 0.82)');
          hGrad.addColorStop(0.78, 'rgba(138, 212, 218, 0.54)');
          hGrad.addColorStop(1, 'rgba(92, 168, 174, 0)');
          ctx.fillStyle = hGrad;
          ctx.beginPath();
          ctx.moveTo(cx0 - cw * 0.52, ty);
          ctx.quadraticCurveTo(cx0, ty - 9, cx0 + cw * 0.52, ty);
          ctx.quadraticCurveTo(cx0 + cw * 0.64 + windShift * 0.6, (ty + by) * 0.5, cx0 + cw * 0.60 + windShift, by);
          ctx.quadraticCurveTo(cx0 + windShift, by + 10, cx0 - cw * 0.60 + windShift, by);
          ctx.quadraticCurveTo(cx0 - cw * 0.64 + windShift * 0.6, (ty + by) * 0.5, cx0 - cw * 0.52, ty);
          ctx.closePath();
          ctx.fill();

          paintFallingWater(ctx, cx0, ty, cw, by - ty, ci, windShift);

          // 每股内部 7 缕高低错落、粗细渐变的飞白狂草水练
          for (let s = 0; s < 7; s++) {
            const lane = (s / 6 - 0.5) * 0.82;
            const ph = (time * ch.speed + s * 0.17 + ci * 0.31) % 1;
            const segH = (by - ty) * (0.28 + (s % 3) * 0.11);
            const sy1 = ty + ph * ((by - ty) - segH * 0.35);
            const sy2 = Math.min(by, sy1 + segH);
            if (sy2 <= sy1 + 4) continue;
            const u1 = clamp((sy1 - ty) / Math.max(1, by - ty), 0, 1);
            const u2 = clamp((sy2 - ty) / Math.max(1, by - ty), 0, 1);
            const wob = Math.sin(time * 3.8 + s * 2.1 + ci) * 2.6;
            const sx1 = cx0 + lane * cw * (0.85 + u1 * 0.25) + windShift * u1;
            const sx2 = cx0 + lane * cw * (0.85 + u2 * 0.35) + windShift * u2 + wob;
            const env = Math.sin(clamp((u1 + u2) * 0.5, 0, 1) * Math.PI);
            ctx.fillStyle = s % 2 === 0
              ? `rgba(248, 254, 255, ${(env * 0.88).toFixed(3)})`
              : `rgba(176, 234, 238, ${(env * 0.64).toFixed(3)})`;
            const bristle = (s % 3 === 0 ? 2.25 : 1.12) * (.65 + env * .45);
            const mx = (sx1 + sx2) * .5 + wob * .4;
            const my = (sy1 + sy2) * .5;
            ctx.beginPath();
            ctx.moveTo(sx1, sy1);
            ctx.quadraticCurveTo(mx + bristle, my, sx2, sy2);
            ctx.quadraticCurveTo(mx - bristle, my, sx1, sy1);
            ctx.fill();
          }

          // 崖唇翻卷雪白水冠浪花
          for (let f = 0; f < 3; f++) {
            const fx = cx0 + (f - 1) * cw * 0.28 + Math.sin(time * 4.2 + f + ci) * 2.5;
            const fr = 7 + (f % 2) * 4 + Math.sin(time * 5 + ci * 2 + f) * 1.8;
            const lipG = ctx.createRadialGradient(fx, ty, 1, fx, ty, fr);
            lipG.addColorStop(0, 'rgba(248, 254, 255, 0.85)');
            lipG.addColorStop(0.6, 'rgba(206, 244, 248, 0.36)');
            lipG.addColorStop(1, 'rgba(206, 244, 248, 0)');
            ctx.fillStyle = lipG;
            ctx.beginPath(); ctx.ellipse(fx, ty, fr * 1.25, fr * 0.65, 0, 0, Math.PI * 2); ctx.fill();
          }
        }

        // D) 非对称崖肩抱地苔岩与瀑口分水岩（外侧深墨压实崖缘、仅迎水侧卷起碎沫；彻底移除半空孤石与硬黑描边！）
        const lipRocks = [
          { ox: -0.53, oy: -0.02, rx: 36, ry: 21, tilt: -0.10, waterSide:  1, isShoulder: true },
          { ox: -0.19, oy:  0.03, rx: 17, ry: 10, tilt:  0.06, waterSide:  0, isShoulder: false },
          { ox:  0.27, oy:  0.05, rx: 14, ry:  9, tilt: -0.08, waterSide:  0, isShoulder: false },
          { ox:  0.51, oy: -0.01, rx: 28, ry: 17, tilt:  0.14, waterSide: -1, isShoulder: true },
        ];
        const drawWaterfallInkRock = (rx, ry, radX, radY, tilt, { submerged = false, waterSide = 0, isShoulder = false } = {}) => {
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(tilt);
          // 岩石底座与崖缘/水线深墨压地暗影（向东南收沉，让岩石真正咬进崖土与深潭）
          const baseWash = ctx.createRadialGradient(radX * 0.14, radY * 0.36, radX * 0.10, radX * 0.10, radY * 0.42, radX * 1.24);
          baseWash.addColorStop(0, submerged ? 'rgba(18, 56, 62, 0.56)' : 'rgba(22, 34, 28, 0.52)');
          baseWash.addColorStop(0.58, submerged ? 'rgba(24, 78, 82, 0.28)' : 'rgba(26, 38, 32, 0.24)');
          baseWash.addColorStop(1, 'rgba(22, 42, 40, 0)');
          ctx.fillStyle = baseWash;
          ctx.beginPath();
          ctx.ellipse(radX * 0.08, radY * 0.46, radX * 1.16, radY * 0.54, 0, 0, Math.PI * 2);
          ctx.fill();

          if (!paintCascadeRock(ctx, radX, radY, tilt < 0)) {
            // 有机不规则斧劈石体（受光西北暖青灰 -> 背光东南深黛石青，底座宽实压进崖面）
            const rg = ctx.createLinearGradient(-radX * 0.85, -radY, radX * 0.85, radY * 0.75);
            rg.addColorStop(0, submerged ? '#56706a' : (isShoulder ? '#627468' : '#586d67'));
            rg.addColorStop(0.50, submerged ? '#364b49' : '#3a4944');
            rg.addColorStop(1, submerged ? '#1f3032' : '#232e2c');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(-radX * 1.04, radY * 0.44);
            ctx.lineTo(-radX * 0.82, -radY * 0.42);
            ctx.lineTo(-radX * 0.22, -radY * 0.96);
            ctx.lineTo(radX * 0.32, -radY * 0.82);
            ctx.lineTo(radX * 0.88, -radY * 0.24);
            ctx.lineTo(radX * 1.02, radY * 0.46);
            ctx.quadraticCurveTo(radX * 0.14, radY * 0.66, -radX * 1.04, radY * 0.44);
            ctx.closePath();
            ctx.fill();

            // 岩面西北受光石棱 + 断续斧劈短皴（零卡通闭口描边）
            ctx.fillStyle = 'rgba(164, 184, 174, 0.22)';
            ctx.beginPath();
            ctx.moveTo(-radX * 0.76, -radY * 0.38);
            ctx.lineTo(-radX * 0.22, -radY * 0.92);
            ctx.lineTo(radX * 0.20, -radY * 0.44);
            ctx.lineTo(-radX * 0.36, -radY * 0.08);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = 'rgba(24, 34, 30, 0.36)';
            ctx.lineWidth = 1.0;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-radX * 0.72, -radY * 0.38);
            ctx.lineTo(-radX * 0.20, -radY * 0.92);
            ctx.lineTo(radX * 0.30, -radY * 0.78);
            ctx.moveTo(-radX * 0.08, -radY * 0.64);
            ctx.lineTo(radX * 0.16, radY * 0.18);
            ctx.moveTo(radX * 0.26, -radY * 0.38);
            ctx.lineTo(radX * 0.54, radY * 0.22);
            ctx.stroke();

            // 没骨青苔湿绿点染（崖肩岩多苔，分水岩薄苔）
            const mossG = ctx.createRadialGradient(-radX * 0.14, -radY * 0.52, 1, -radX * 0.14, -radY * 0.52, radX * 0.68);
            mossG.addColorStop(0, isShoulder ? 'rgba(66, 138, 88, 0.80)' : 'rgba(68, 142, 96, 0.62)');
            mossG.addColorStop(0.62, 'rgba(48, 112, 76, 0.36)');
            mossG.addColorStop(1, 'rgba(44, 100, 70, 0)');
            ctx.fillStyle = mossG;
            ctx.beginPath();
            ctx.ellipse(-radX * 0.12, -radY * 0.48, radX * 0.62, radY * 0.34, -0.14, 0, Math.PI * 2);
            ctx.fill();
          }

          // 水沫只贴合真实迎水侧与半淹水线，绝不在干崖肩岩底画整圈白底！
          if (submerged) {
            const subTint = ctx.createLinearGradient(0, radY * 0.08, 0, radY * 0.62);
            subTint.addColorStop(0, 'rgba(54, 148, 146, 0)');
            subTint.addColorStop(0.55, 'rgba(56, 152, 150, 0.48)');
            subTint.addColorStop(1, 'rgba(220, 248, 250, 0.62)');
            ctx.fillStyle = subTint;
            ctx.beginPath();
            ctx.ellipse(0, radY * 0.36, radX * 1.06, radY * 0.34, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (waterSide !== 0) {
            // 崖肩岩仅在临瀑一侧激起碎白水花
            const fx = waterSide * radX * 0.62;
            const foamG = ctx.createRadialGradient(fx, radY * 0.24, 2, fx, radY * 0.24, radX * 0.58);
            foamG.addColorStop(0, 'rgba(238, 252, 254, 0.68)');
            foamG.addColorStop(0.6, 'rgba(194, 236, 240, 0.24)');
            foamG.addColorStop(1, 'rgba(194, 236, 240, 0)');
            ctx.fillStyle = foamG;
            ctx.beginPath();
            ctx.ellipse(fx, radY * 0.26, radX * 0.54, radY * 0.26, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // 瀑中低矮分水岩被上游急流翻卷过肩
            const crestG = ctx.createRadialGradient(0, radY * 0.30, 1, 0, radY * 0.30, radX * 0.96);
            crestG.addColorStop(0, 'rgba(240, 252, 254, 0.64)');
            crestG.addColorStop(0.55, 'rgba(190, 234, 240, 0.24)');
            crestG.addColorStop(1, 'rgba(190, 234, 240, 0)');
            ctx.fillStyle = crestG;
            ctx.beginPath();
            ctx.ellipse(0, radY * 0.32, radX * 0.94, radY * 0.28, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        };

        for (let rk = 0; rk < lipRocks.length; rk++) {
          const sr = lipRocks[rk];
          drawWaterfallInkRock(c.x + sr.ox * w, topY + sr.oy * h, sr.rx, sr.ry, sr.tilt, {
            submerged: false,
            waterSide: sr.waterSide,
            isShoulder: sr.isShoulder,
          });
        }

        // D2) 潭底水线半淹暗礁（非对称大小，紧贴瀑底水面并被前景水雾云团半遮挡！）
        const poolRocks = [
          { ox: -0.39, dy: 15, rx: 27, ry: 13, tilt: -0.09 },
          { ox:  0.31, dy: 21, rx: 19, ry: 10, tilt:  0.12 },
        ];
        for (let rk = 0; rk < poolRocks.length; rk++) {
          const pr = poolRocks[rk];
          drawWaterfallInkRock(c.x + windShift * 0.8 + pr.ox * w, botY + pr.dy, pr.rx, pr.ry, pr.tilt, {
            submerged: true,
          });
        }

        // E) 瀑底翻滚升腾的 9 团多层次水雾云团 + 3 圈扩展碧潭涟漪
        for (let m = 0; m < 9; m++) {
          const u = (m / 8) - 0.5;
          const bobPh = (time * 0.45 + m * 0.23) % 1;
          const env = Math.sin(bobPh * Math.PI);
          const mx = c.x + windShift + u * w * 1.08 + Math.sin(time * 1.9 + m * 1.7) * 8;
          const my = botY + 12 - bobPh * 34 + (m % 2) * 8;
          const mr = 28 + (m % 3) * 14 + bobPh * 16;
          const mistG = ctx.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
          mistG.addColorStop(0, `rgba(244, 252, 254, ${(0.44 + env * 0.22).toFixed(3)})`);
          mistG.addColorStop(0.55, `rgba(202, 238, 240, ${(0.20 + env * 0.12).toFixed(3)})`);
          mistG.addColorStop(1, 'rgba(182, 224, 228, 0)');
          ctx.fillStyle = mistG;
          ctx.beginPath(); ctx.ellipse(mx, my, mr * 1.25, mr * 0.72, 0, 0, Math.PI * 2); ctx.fill();
        }
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const rp = (time * 0.48 + rIdx * 0.33) % 1;
          const rr = w * (0.34 + rp * 0.68);
          ctx.strokeStyle = `rgba(232, 252, 254, ${((1 - rp) * 0.52).toFixed(3)})`;
          ctx.lineWidth = 2.2 * (1 - rp * 0.55);
          ctx.beginPath();
          ctx.ellipse(c.x + windShift, botY + 16, rr, rr * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      // 1. 柔和羽化中轴雾气带（无任何直边硬框！用 4 枚纵向错位柔焦雾团叠出写意水墨感）
      for (let m = 0; m < 4; m++) {
        const u = (m + 0.5) / 4;
        const my = topY + u * h;
        const mx = c.x + windShift * u + Math.sin(time * 1.8 + m * 1.4 + c.phase) * 2.5;
        const mr = Math.max(8, w * (0.62 + u * 0.34));
        const ma = Math.sin(u * Math.PI) * (isWater ? 0.24 : (isSnow ? 0.16 : 0.19));
        if (ma < 0.02 || !Number.isFinite(mx) || !Number.isFinite(my)) continue;
        ctx.save();
        ctx.translate(mx, my);
        ctx.scale(0.82, 1.35);
        const mg = ctx.createRadialGradient(0, 0, mr * 0.08, 0, 0, mr);
        if (isWater) {
          mg.addColorStop(0, `rgba(226, 244, 248, ${ma.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(186, 222, 232, 0)');
        } else if (isSnow) {
          mg.addColorStop(0, `rgba(236, 244, 252, ${ma.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(216, 230, 242, 0)');
        } else {
          mg.addColorStop(0, `rgba(222, 180, 124, ${ma.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(196, 146, 92, 0)');
        }
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // 2. 手绘水墨流丝（首尾渐隐、微带风弧摇曳，彻底替代塑料梯形！）
      ctx.lineCap = 'round';
      const strands = c.isGrand ? 18 : (isWater ? 6 : 5);
      const fallSpeed = isWater ? 1.45 : (isSnow ? 0.72 : 0.96);
      for (let s = 0; s < strands; s++) {
        const lane = (s / (strands - 1) - 0.5) * 0.88;
        const phase = (time * fallSpeed + s * 0.23 + c.phase) % 1;
        const segLen = h * (isWater ? 0.32 : 0.24);
        const y1 = topY + phase * (h - segLen * 0.45);
        const y2 = Math.min(botY, y1 + segLen);
        if (y2 <= y1 + 3) continue;
        const u1 = clamp((y1 - topY) / h, 0, 1);
        const u2 = clamp((y2 - topY) / h, 0, 1);
        const wob = Math.sin(time * 3.1 + s * 1.9 + c.phase) * 2.4;
        const x1 = c.x + lane * w * (0.72 + u1 * 0.35) + windShift * u1 + wob * 0.4;
        const x2 = c.x + lane * w * (0.72 + u2 * 0.42) + windShift * u2 + wob;
        const env = Math.sin(clamp((u1 + u2) * 0.5, 0, 1) * Math.PI);
        const sa = env * (isWater ? 0.68 : (isSnow ? 0.52 : 0.56));
        if (sa < 0.03) continue;
        ctx.strokeStyle = isWater
          ? `rgba(244, 252, 255, ${sa.toFixed(3)})`
          : isSnow
            ? `rgba(244, 249, 255, ${sa.toFixed(3)})`
            : `rgba(238, 198, 144, ${sa.toFixed(3)})`;
        ctx.lineWidth = (c.isGrand ? 3.2 : (isWater ? 1.7 : 1.2)) * (0.65 + env * 0.45);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) * 0.5 + wob * 0.5, (y1 + y2) * 0.5, x2, y2);
        ctx.stroke();
      }

      // 3. 崖唇轻卷溢出雾 + 崖底水沫/沙雪微晕（紧贴真实崖唇与崖脚，无生硬截断）
      const footX = c.x + windShift;
      const footR = Math.max(8, w * 1.15 + Math.sin(time * 3.4 + c.phase) * 3);
      if (Number.isFinite(footX) && Number.isFinite(botY) && footR > 4) {
        const fg = ctx.createRadialGradient(footX, botY, footR * 0.10, footX, botY, footR);
        if (isWater) {
          fg.addColorStop(0, 'rgba(238, 250, 252, 0.48)');
          fg.addColorStop(0.58, 'rgba(182, 218, 226, 0.22)');
          fg.addColorStop(1, 'rgba(182, 218, 226, 0)');
        } else if (isSnow) {
          fg.addColorStop(0, 'rgba(242, 248, 255, 0.34)');
          fg.addColorStop(1, 'rgba(220, 234, 244, 0)');
        } else {
          fg.addColorStop(0, 'rgba(218, 178, 126, 0.34)');
          fg.addColorStop(1, 'rgba(186, 142, 92, 0)');
        }
        ctx.save();
        ctx.translate(footX, botY);
        ctx.scale(1.15, 0.38);
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, footR, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  return {
    cascades,
    render,
  };
}
