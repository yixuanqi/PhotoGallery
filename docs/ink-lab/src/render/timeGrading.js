// Phase 2: 零重烘屏幕级四时辰调色层（dusk / wind / night / dawn）
// 切时辰绝不清空视觉分块缓存（0 ms 切换，0 次重烘），并联动灯火辉光与宣纸暗角。

export const TIME_GRADING_PRESETS = Object.freeze({
  dusk: Object.freeze({
    id: 'dusk',
    label: '暮沙残阳',
    topWash: 'rgba(225, 123, 47, 0.19)',
    botWash: 'rgba(70, 27, 35, 0.15)',
    multiplyTint: null,
    vignetteAlpha: 0.24,
    lanternGlowBoost: 1.0,
  }),
  wind: Object.freeze({
    id: 'wind',
    label: '苍昼朔风',
    topWash: 'rgba(220, 239, 244, 0.13)',
    botWash: 'rgba(48, 85, 104, 0.08)',
    multiplyTint: 'rgba(232, 240, 246, 0.12)',
    vignetteAlpha: 0.16,
    lanternGlowBoost: 0.65,
  }),
  night: Object.freeze({
    id: 'night',
    label: '血月孤夜',
    topWash: 'rgba(20, 48, 81, 0.51)',
    botWash: 'rgba(8, 23, 50, 0.62)',
    multiplyTint: 'rgba(24, 82, 157, 0.52)',
    vignetteAlpha: 0.38,
    lanternGlowBoost: 1.75,
  }),
  dawn: Object.freeze({
    id: 'dawn',
    label: '破晓天光',
    topWash: 'rgba(255, 211, 144, 0.22)',
    botWash: 'rgba(48, 117, 138, 0.18)',
    multiplyTint: 'rgba(255, 236, 204, 0.10)',
    vignetteAlpha: 0.14,
    lanternGlowBoost: 0.55,
  }),
});

// Four small fixed canvases, independent of display resolution. Light and
// vignetting are composited once per time of day, never once per actor.
const washes = new Map();
function bakeLight(preset) {
  if (washes.has(preset.id)) return washes.get(preset.id);
  if (typeof document === 'undefined') return null;
  const sheet = document.createElement('canvas');
  sheet.width = 640;
  sheet.height = 360;
  const c = sheet.getContext('2d');
  const night = preset.id === 'night';
  const dusk = preset.id === 'dusk';
  const noon = preset.id === 'wind';
  const right = night || preset.id === 'dawn';
  const wash = c.createLinearGradient(0, 0, 0, 360);
  wash.addColorStop(0, preset.topWash);
  wash.addColorStop(1, preset.botWash);
  c.fillStyle = wash;
  c.fillRect(0, 0, 640, 360);
  if (right) {
    c.translate(640, 0);
    c.scale(-1, 1);
  }
  const pool = c.createRadialGradient(76, -25, 0, 90, 0, 440);
  pool.addColorStop(0, night ? 'rgba(160,216,246,.33)' : dusk ? 'rgba(255,197,94,.32)' : 'rgba(255,247,209,.36)');
  pool.addColorStop(1, night ? 'rgba(94,152,195,0)' : 'rgba(255,226,175,0)');
  c.fillStyle = pool;
  c.globalAlpha = noon ? .52 : 1;
  c.fillRect(0, 0, 640, 360);
  // Bands of light extend from the same side as the existing cast shadows.
  c.globalAlpha *= night ? .43 : .65;
  const rays = c.createLinearGradient(0, 0, 300, noon ? -300 : -222);
  const rgb = night ? '161,213,245' : noon ? '245,254,255' : '255,231,157';
  for (const [t, a] of [[0,0],[.035,.08],[.10,.01],[.13,.13],[.153,.04],[.24,.16],[.30,0],[.49,0],[.53,.07],[.55,0],[1,0]]) {
    rays.addColorStop(t, 'rgba(' + rgb + ',' + a + ')');
  }
  c.fillStyle = rays;
  c.fillRect(0, 0, 640, 360);
  c.globalAlpha = 1;
  const vignette = c.createRadialGradient(319, 172, 117, 308, 146, 398);
  vignette.addColorStop(0, 'rgba(14,17,24,0)');
  vignette.addColorStop(1, 'rgba(' + (night ? '4,9,24' : '36,19,21') + ',' + preset.vignetteAlpha + ')');
  c.fillStyle = vignette;
  c.fillRect(0, 0, 640, 360);
  if (night) {
    const moon = c.createRadialGradient(323, 173, 50, 323, 173, 256);
    moon.addColorStop(0, 'rgba(0,0,0,.38)');
    moon.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = moon;
    c.fillRect(0, 0, 640, 360);
  }
  washes.set(preset.id, sheet);
  return sheet;
}

export function drawTimeGradingOverlay(ctx, viewW, viewH, timeId = 'dusk', focus = 0) {
  if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW <= 2 || viewH <= 2) return;
  const preset = TIME_GRADING_PRESETS[timeId] || TIME_GRADING_PRESETS.dusk;
  const light = bakeLight(preset);
  ctx.save();
  ctx.globalAlpha *= 1 - focus * (timeId === 'night' ? .31 : .29);
  if (preset.multiplyTint) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = preset.multiplyTint;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (light) ctx.drawImage(light, 0, 0, viewW, viewH);
  else {
    ctx.fillStyle = preset.topWash;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  ctx.restore();
}
