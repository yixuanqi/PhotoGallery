// Pigment plates in reading order: windblown sand, split rock, ripples, leaf litter.
// Only the water shader needs CPU samples. Keep one signed byte per texel.
const wash = typeof Image === 'function' ? new Image() : null;
// A cold boot can commit the spawn block before the decoder finishes. Keep
// references to live canvases and their existing projection only, never RGBA.
const pending = new Map();
let ripples = null;
if (wash) {
  wash.onload = () => {
    for (const [canvas, block] of pending) {
      if (!canvas.width || !canvas.height) continue;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop'; // retain existing edge fades
      drawWash(ctx, block);
      ctx.restore();
    }
    pending.clear();
    const swatch = document.createElement('canvas');
    swatch.width = swatch.height = 512;
    try {
      const ctx = swatch.getContext('2d');
      ctx.drawImage(wash, 0, 512, 512, 512, 0, 0, 512, 512);
      const rgba = ctx.getImageData(0, 0, 512, 512).data;
      const signed = new Int8Array(512 * 512);
      for (let k = 0; k < signed.length; k++) {
        const alpha = rgba[k * 4 + 3];
        signed[k] = rgba[k * 4] > 120 ? Math.min(115, alpha * 1.35) : -alpha * .46;
      }
      ripples = signed;
    } catch {
      // Local file previews may forbid readback. Keep the original water shader.
    } finally {
      swatch.width = swatch.height = 0;
    }
  };
  wash.onerror = () => pending.clear();
  wash.src = './src/render/art/wild-wash.webp';
}

// Called only while baking existing water sprites. Never changes their coverage or depth.
export function waterPigment(x, y, depth, n1, n2) {
  if (!ripples) return 0;
  const u = Math.floor(x * .47 + 38 * n1) & 511;
  const v = Math.floor(y * .72 + 11 * n2 + 14 * n1) & 511;
  return ripples[(v << 9) + u] * (.88 - depth * .31);
}

function tile(ctx, b, cell, w, h, opacity) {
  const x0 = Math.floor(b.scrX0 / w) * w - b.scrX0;
  const y0 = Math.floor(b.scrY0 / h) * h - b.scrY0;
  ctx.globalAlpha = opacity;
  for (let y = y0; y < b.bh * b.bakeScale; y += h) {
    for (let x = x0; x < b.bw * b.bakeScale; x += w) {
      ctx.drawImage(wash, (cell & 1) * 512, (cell >> 1) * 512, 512, 512, x, y, w, h);
    }
  }
}

// In the projected image a steep face repeats source rows. Collect runs into
// one clip, using the existing padded lookup, never resampling the height map.
function clipFaces(ctx, { srcY, bw, bh, bakeScale: step }) {
  if (!srcY) return false;
  let found = false;
  ctx.beginPath();
  for (let i = 1; i < bw - 1; i += 2) {
    let start = -1;
    for (let j = 2; j < bh - 1; j++) {
      const k = j * bw + i;
      const dy = j < bh - 2 ? srcY[k + 2 * bw] - srcY[k - 2 * bw] : -1;
      const face = srcY[k] && dy >= 0 &&
        (dy <= 2 * step || Math.abs(srcY[k + 1] - srcY[k - 1]) > 2 * step);
      if (face) {
        if (start < 0) start = j;
      } else if (start >= 0) {
        ctx.rect((i - 1) * step, start * step, 2 * step, (j - start) * step);
        start = -1;
        found = true;
      }
    }
  }
  if (found) ctx.clip();
  ctx.beginPath();
  return found;
}

function drawWash(ctx, b) {
  ctx.save();
  if (b.isCoarse) ctx.scale(1 / b.bakeScale, 1 / b.bakeScale);
  tile(ctx, b, 0, 684, 450, .91);
  tile(ctx, b, 3, 500, 342, .33);
  if (clipFaces(ctx, b)) tile(ctx, b, 1, 406, 324, .93);
  ctx.restore();
}

export function forgetTerrainWash(canvas) {
  pending.delete(canvas);
}

function paintWhenReady(ctx, baked) {
  if (!wash) return;
  if (!wash.complete) {
    const { scrX0, scrY0, bw, bh, bakeScale, srcY, isCoarse } = baked;
    pending.set(ctx.canvas, { scrX0, scrY0, bw, bh, bakeScale, srcY, isCoarse });
  } else if (wash.naturalWidth) {
    drawWash(ctx, baked);
  }
}

export function paintTerrainWash(ctx, baked) {
  if (wash && !baked.isCoarse) paintWhenReady(ctx, baked);
}

// Preview canvases store one texel per coarse sample, not one per world pixel.
export function paintTerrainPreview(ctx, baked) {
  if (baked.isCoarse) paintWhenReady(ctx, baked);
}

// These stamps follow the clip of the original painted silhouette.
export function paintCragTexture(ctx, x, y, w, h) {
  if (wash?.complete && wash.naturalWidth) ctx.drawImage(wash, 512, 0, 512, 512, x, y, w, h);
}

export function paintFallingWater(ctx, x, y, w, h, column, wind) {
  if (!wash?.complete || !wash.naturalWidth) return;
  ctx.save();
  ctx.clip();
  ctx.transform(wind / h, 1, -1, 0, x + w * .7, y - 6);
  ctx.drawImage(wash, 0, 512 + column * 120, 512, 150, 0, 0, h + 18, w * 1.4);
  ctx.restore();
}
