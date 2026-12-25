// Artist's turntables run S, SE, E, NE, N, NW, W, SW. Movement sectors
// run clockwise from east. Each cell contains a neck-registered upper body.
export const VIEW_ROWS = Object.freeze([
  'hero', 'general', 'shen', 'chiwei', 'raider', 'spearman', 'archer',
  'hookman', 'shieldman', 'bomber', 'monolith', 'yantuo', 'xiewujiu', 'chile_windlord',
  'thunder_lord', 'liuqinglan', 'vineguard', 'dart_stalker', 'vine_hunter', 'moss_brute',
  'steppe_scout', 'lasso_hunter', 'steppe_mauler', 'thunder_halberdier', 'magnet_bruiser',
  'qin', 'qin_awakened', 'ember_revenant',
]);
const widths = [59,63,54,56,51,55,49,54,55,51,62,64,55,64,
  62,53,51,46,51,69,49,53,61,54,59,32,32,53];
const heights = [34,34,31,34,28,31,29,30,31,28,31,34,37,34,
  35,31,31,28,31,34,29,30,34,34,33,18,18,30];

function load(src) {
  if (typeof Image === 'undefined') return null;
  const image = new Image();
  image.src = src;
  return image;
}
const pages = [
  load('./src/render/art/martial-desert.webp'),
  load('./src/render/art/martial-mountain.webp'),
];
const views = Object.create(null);
for (let i = 0; i < VIEW_ROWS.length; i++) {
  views[VIEW_ROWS[i]] = Array.from({ length: 8 }, (_, dir) => ({
    image: pages[i < 14 ? 0 : 1],
    x: ((2 - dir) & 7) * 104, y: (i % 14) * 128,
    width: widths[i], height: heights[i],
  }));
}

export function combatCell(arch, dir) {
  const frame = views[arch]?.[dir];
  const page = frame?.image;
  // Both layers opt in together. Keep the previous painter as a load fallback.
  return page?.complete && page.naturalWidth === 832 && page.naturalHeight === 1792 ? frame : null;
}

// A worn scarf is tinted just once per costume and direction, never per actor
// or per animation frame. Preserve eyes, face, and the neck registration.
const costumes = new WeakMap();
function tinted(frame, palette) {
  let cache = costumes.get(palette);
  if (!cache) { cache = new Map(); costumes.set(palette, cache); }
  if (cache.has(frame)) return cache.get(frame);
  const canvas = document.createElement('canvas');
  canvas.width = 104; canvas.height = 60;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(frame.image, frame.x, frame.y, 104, 60, 0, 0, 104, 60);
  ctx.globalCompositeOperation = 'source-atop';
  const dye = ctx.createLinearGradient(0, 0, 0, 60);
  dye.addColorStop(0, palette.hatTop);
  dye.addColorStop(.42, palette.hatMid);
  dye.addColorStop(.60, 'transparent');
  dye.addColorStop(.79, 'transparent');
  dye.addColorStop(1, palette.scarf);
  ctx.fillStyle = dye;
  ctx.globalAlpha = .62;
  ctx.fillRect(0, 0, 104, 60);
  cache.set(frame, canvas);
  return canvas;
}

// The upper 60 texels include 6 texels of collar below the live neck.
// No arm pixels are carried across with the head when it tilts.
export function drawTurnHead(ctx, frame, neck, sc, tilt, palette = null) {
  const w = frame.width * sc, h = frame.height * sc;
  const tint = palette && palette.chestStyle !== 'none' && typeof document !== 'undefined'
    ? tinted(frame, palette) : null;
  ctx.save();
  ctx.translate(neck.x, neck.y);
  ctx.rotate(Math.max(-.42, Math.min(.42, tilt)));
  ctx.drawImage(tint || frame.image, tint ? 0 : frame.x, tint ? 0 : frame.y,
    104, 60, -w * .5, -h * .9, w, h);
  ctx.restore();
}

export function drawTurnCoat(ctx, frame, neck, pelvis, sc, flash, player = false) {
  const dx = pelvis.x - neck.x, dy = pelvis.y - neck.y;
  const len = Math.hypot(dx, dy), w = frame.width * sc;
  // Stop a player's lapels under the animated sash. Other actors carry
  // their own painted belt. Pivot at the same neck as the head layer.
  ctx.save();
  ctx.translate(neck.x, neck.y);
  ctx.rotate(Math.atan2(-dx, dy));
  if (flash > 0) ctx.globalAlpha *= .55;
  ctx.drawImage(frame.image, frame.x, frame.y + 51, 104, player ? 59 : 74,
    -w * .5, -2.2 * sc, w, len + (player ? 3.8 : 8) * sc);
  ctx.restore();
}
