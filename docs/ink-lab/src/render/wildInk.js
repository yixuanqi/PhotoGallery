// Landscape paintings are drawn once, into the same world-space sprite
// rectangles the original renderer uses. Physics never reads these images.
function sheet(url) {
  if (typeof Image !== 'function') return null;
  const im = new Image();
  im.src = url;
  return im;
}
const trees = sheet('./src/render/art/wild-trees.webp');
const stones = sheet('./src/render/art/wild-stones.webp');

// Source rectangles on the original plates and horizontal root registration.
const crowns = [
  [0,0,414,411,.43], [429,0,393,410,.51], [828,4,426,406,.39],
  [9,422,407,409,.32], [437,420,388,411,.51], [832,418,422,412,.36],
  [0,841,401,409,.39], [419,839,407,410,.49], [838,840,416,408,.49],
];
const outcrops = [
  [11,49,332,281,.50], [367,112,347,204,.51], [778,15,255,340,.48], [1091,112,346,221,.5],
  [12,375,334,318,.50], [366,439,357,231,.50], [736,375,336,315,.50], [1086,474,351,165,.50],
  [6,739,350,293,.50], [365,710,353,333,.47], [726,751,354,277,.39], [1089,740,357,307,.50],
];

// Cache width, height, original foot Y, painted size, atlas cell choices.
// The second plate starts after the nine tree cells.
const rockBase = crowns.length;
const forms = {
  huyang:          [310,285,248,249,219, 0],
  dead_tree:       [240,225,196,154,151, 1],
  pine:            [290,270,234,209,194, 2],
  snow_pine:       [280,265,230,192,188, 3,4],
  willow:          [300,270,232,224,204, 5],
  bamboo_grove:    [210,250,220,137,181, 6],
  rf_kapok:        [380,340,294,259,244, 7],
  rf_banyan:       [390,330,282,317,235, 8],
  gr_willow:       [304,286,244,228,229, 5],
  rock:            [190,155,130, 91, 70, rockBase + 0, rockBase + 2, rockBase + 1, rockBase + 3],
  snow_rock:       [184,150,126, 90, 69, rockBase + 4, rockBase + 5],
  rf_moss_rock:    [160,120, 94, 71, 50, rockBase + 6],
  shrub:           [170,128,102, 92, 58, rockBase + 10],
  reed_cluster:    [136,108, 90, 91, 85, rockBase + 9, rockBase + 8, rockBase + 9],
  gr_reed_bed:     [176,124, 96,122, 97, rockBase + 9],
  gr_tall_grass:   [160,104, 80,128, 69, rockBase + 8],
  rf_fern:         [180,120, 94,130, 82, rockBase + 11],
};
function stamp(ctx, cell, x, y, w, h) {
  const leaf = cell < rockBase;
  const atlas = leaf ? trees : stones;
  const ratio = atlas.naturalWidth / (leaf ? 1254 : 1448);
  const [sx,sy,sw,sh,root] = leaf ? crowns[cell] : outcrops[cell - rockBase];
  ctx.drawImage(atlas, sx * ratio, sy * ratio, sw * ratio, sh * ratio, x - w * root, y - h, w, h);
}

function place(ctx, form, variant) {
  const [cw,ch,ay,width,height] = form;
  const cell = form[5 + variant % (form.length - 5)];
  const flat = cell === rockBase + 1 || cell === rockBase + 3 || cell === rockBase + 5;
  const w = width * (variant === 2 ? .87 : variant === 3 ? 1.09 : 1);
  const h = height * (flat ? .76 : 1) * (variant === 1 ? .94 : variant === 3 ? .88 : 1);
  ctx.save();
  ctx.resetTransform();
  ctx.clearRect(0, 0, cw, ch);
  ctx.translate(cw / 2, ay);
  ctx.save();
  ctx.translate(3, 3);
  ctx.scale(Math.min(cw * .45, w * (cell < rockBase ? .42 : .56)), Math.min(ch - ay - 4, h * .13 + 5));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(25,22,16,.5)');
  g.addColorStop(.57, 'rgba(36,30,18,.22)');
  g.addColorStop(1, 'rgba(45,37,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
  ctx.imageSmoothingQuality = 'high';
  if (variant & 1) ctx.scale(-1, 1);
  if (cell === 6 && variant >= 2) {
    ctx.globalAlpha = .58;
    stamp(ctx, cell, -26, -5, w * .78, h * 1.05);
    ctx.globalAlpha = 1;
  }
  if (cell === rockBase + 9 || cell === rockBase + 8) ctx.globalAlpha = .88;
  stamp(ctx, cell, 0, Math.min(6, ch - ay - 2), w, h);
  ctx.restore();
}

export function bakeWildProp(key, fallback) {
  const colon = key.indexOf(':');
  const form = colon < 0 ? null : forms[key.slice(0, colon)];
  if (!form || !trees) return fallback();
  const variant = Number(key.slice(colon + 1));
  if (!Number.isInteger(variant) || variant < 0) return fallback();
  const atlas = form[5] < rockBase ? trees : stones;
  if (!atlas.complete) {
    const original = fallback();
    atlas.addEventListener('load', () => {
      if (original?.canvas?.width === form[0] && original.canvas.height === form[1]) place(original.canvas.getContext('2d'), form, variant);
    }, { once: true });
    return original;
  }
  if (!atlas.naturalWidth) return fallback();
  const [w,h,ay] = form;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  place(canvas.getContext('2d'), form, variant);
  return { canvas, w, h, ax: w / 2, ay };
}

export function paintWetStone(ctx, x, y, rx, ry, flip = false) {
  if (!stones?.complete || !stones.naturalWidth) return false;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  stamp(ctx, rockBase + 7, 0, ry, rx * 2.07, ry * 2.1);
  ctx.restore();
  return true;
}

export function paintCascadeRock(ctx, rx, ry, flip) {
  if (!stones?.complete || !stones.naturalWidth) return false;
  ctx.save();
  if (flip) ctx.scale(-1, 1);
  stamp(ctx, rockBase + 6, 0, ry * .65, rx * 2.18, ry * 1.82);
  ctx.restore();
  return true;
}

// A few small strokes in the existing ground-detail cells. These are baked once.
export function paintGroundTuft(ctx, x, y, biome, size, lean) {
  if (!stones?.complete || !stones.naturalWidth || biome.snow > .5) return false;
  const fern = biome.rainforest > .35;
  ctx.save();
  ctx.globalAlpha *= fern ? .72 : .81;
  ctx.translate(x, y);
  if (lean < .5) ctx.scale(-1, 1);
  stamp(ctx, rockBase + (fern ? 11 : 8), 0, 2, 18 + size * 19, 8 + size * (fern ? 14 : 10));
  ctx.restore();
  return true;
}

// In the plateau the wind and the hero both displace the tips. Shear about
// the foot so the same displacement never moves a tuft across the ground.
export function paintWindGrass(ctx, offset, flipSign, variant) {
  if (!stones?.complete || !stones.naturalWidth) return false;
  const high = variant % 3 === 1;
  const h = high ? 30 : 25;
  ctx.save();
  ctx.transform(flipSign, 0, -offset / (h - 1), 1, 0, 0);
  ctx.globalAlpha *= .91;
  stamp(ctx, rockBase + (high ? 9 : 8), 0, 1, high ? 34 : 43, h);
  ctx.restore();
  return true;
}
