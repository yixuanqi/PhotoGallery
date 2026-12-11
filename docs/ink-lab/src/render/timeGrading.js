// Phase 2: 零重烘屏幕级四时辰调色层（dusk / wind / night / dawn）
// 切时辰绝不清空视觉分块缓存（0 ms 切换，0 次重烘），并联动灯火辉光与宣纸暗角。

export const TIME_GRADING_PRESETS = Object.freeze({
  dusk: Object.freeze({
    id: 'dusk',
    label: '暮沙残阳',
    topWash: 'rgba(198, 120, 62, 0.14)',
    botWash: 'rgba(62, 34, 22, 0.08)',
    multiplyTint: null,
    vignetteAlpha: 0.24,
    lanternGlowBoost: 1.0,
  }),
  wind: Object.freeze({
    id: 'wind',
    label: '苍昼朔风',
    topWash: 'rgba(220, 232, 242, 0.16)',
    botWash: 'rgba(186, 198, 206, 0.08)',
    multiplyTint: 'rgba(232, 240, 246, 0.12)',
    vignetteAlpha: 0.16,
    lanternGlowBoost: 0.65,
  }),
  night: Object.freeze({
    id: 'night',
    label: '血月孤夜',
    topWash: 'rgba(18, 24, 42, 0.48)',
    botWash: 'rgba(32, 16, 22, 0.42)',
    multiplyTint: 'rgba(36, 46, 74, 0.44)',
    vignetteAlpha: 0.46,
    lanternGlowBoost: 1.75,
  }),
  dawn: Object.freeze({
    id: 'dawn',
    label: '破晓天光',
    topWash: 'rgba(248, 206, 146, 0.22)',
    botWash: 'rgba(164, 188, 212, 0.12)',
    multiplyTint: 'rgba(255, 236, 204, 0.10)',
    vignetteAlpha: 0.14,
    lanternGlowBoost: 0.55,
  }),
});

export function drawTimeGradingOverlay(ctx, viewW, viewH, timeId = 'dusk') {
  const preset = TIME_GRADING_PRESETS[timeId] || TIME_GRADING_PRESETS.dusk;
  if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW <= 2 || viewH <= 2) return;
  ctx.save();

  if (preset.multiplyTint) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = preset.multiplyTint;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.globalCompositeOperation = 'source-over';
  }

  const g = ctx.createLinearGradient(0, 0, 0, viewH);
  g.addColorStop(0, preset.topWash);
  g.addColorStop(1, preset.botWash);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, viewW, viewH);

  // 柔和宣纸暗角
  const rad = Math.max(viewW, viewH) * 0.72;
  const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, rad * 0.45, viewW * 0.5, viewH * 0.5, rad);
  vg.addColorStop(0, 'rgba(18, 14, 11, 0)');
  vg.addColorStop(1, `rgba(18, 14, 11, ${preset.vignetteAlpha})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.restore();
}
