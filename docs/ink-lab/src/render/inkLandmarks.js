// Crop once into the normal LRU entry. Keep the existing canvas, depth anchor,
// interaction box and the separate moving parts (fire, cloth, NPCs, etc.).
function load(src) {
  if (typeof Image !== 'function') return null;
  const image = new Image();
  image.src = src;
  return image;
}

const halls = load('./src/render/art/ink-halls.webp');
const post = load('./src/render/art/ink-outpost.webp');

// Atlas coordinates refer to the unscaled paintings. Destination bounds
// are relative to the existing sprite's foot point in world space.
const props = {
  tea_shed:       [halls,   0,  62, 414, 343, -101, -123, 202, 128],
  gate_tower:     [halls, 415,  23, 423, 384,  -77, -155, 154, 161],
  watchtower:     [halls, 930,   0, 316, 406,  -55, -166, 135, 170],
  pavilion:       [halls,   7, 428, 402, 394,  -93, -166, 186, 181],
  snow_pavilion:  [halls, 426, 430, 401, 394,  -84, -141, 168, 154],
  citadel_palace: [halls, 831, 445, 423, 378, -223, -254, 446, 264],
  archway:        [halls,   0, 849, 415, 389, -119, -160, 238, 163],
  rf_shrine_stone:[halls, 418, 848, 416, 393,  -31,  -54,  62,  59],
  gr_relay_ruin:  [halls, 838, 864, 416, 360, -104, -115, 208, 123],
  stone_pillar:   [post,  109,   5, 201, 352,  -22,  -92,  58,  96],
  snow_pillar:    [post,  459,   4, 171, 352,  -24,  -95,  48,  99],
  obsidian_pillar:[post,  826,   6, 159, 352,  -25, -125,  50, 130],
  ruined_wall:    [post, 1092,  80, 352, 230,  -76,  -50, 152,  55],
  war_drum:       [post,    0, 371, 357, 344,  -31,  -54,  62,  59],
  weapon_rack:    [post,  391, 364, 317, 350,  -34,  -74,  68,  78],
  brazier:        [post,  767, 430, 274, 270,  -23,  -35,  46,  39],
  stone_lantern:  [post, 1151, 365, 234, 350,  -23,  -75,  46,  78],
  sword_cluster:  [post,    4, 722, 351, 356,  -39,  -53,  78,  65],
  wood_barricade: [post,  366, 789, 347, 268,  -44,  -43,  88,  48],
  cart_wreck:     [post,  721, 786, 363, 276,  -46,  -49, 102,  56],
  pottery_jar:    [post, 1140, 754, 255, 310,  -14,  -30,  28,  33],
};

export function finishInkProp(key, sprite) {
  if (!sprite.canvas || !halls) return;
  // Broken drums, explosive jars and incense vessels must remain distinct.
  if (key === 'war_drum:1' || key === 'pottery_jar:1' || key === 'brazier:1') return;
  const [type, variant] = key.split(':');
  const bounds = props[type];
  if (!bounds) return;
  const [sheet, x, y, sw, sh, left, top, w, h] = bounds;
  if (!sheet.complete) {
    sheet.addEventListener('load', () => finishInkProp(key, sprite), { once: true });
    return;
  }
  if (!sheet.naturalWidth) return;
  const { canvas, ax, ay } = sprite;
  const ctx = canvas.getContext('2d');
  const scale = sheet.naturalWidth / (sheet === halls ? 1254 : 1448);
  ctx.save();
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(ax, ay);
  // A diffuse ink wash under the feet grounds the cutouts without an opaque base.
  ctx.save();
  ctx.translate(w * .04, 3);
  ctx.scale(Math.min(w * .56, ax * .91), Math.min(canvas.height - ay - 3, w * .13 + 5));
  const shade = ctx.createRadialGradient(0, 0, .08, 0, 0, 1);
  shade.addColorStop(0, 'rgba(35,24,22,.47)');
  shade.addColorStop(.74, 'rgba(35,24,22,.16)');
  shade.addColorStop(1, 'rgba(35,24,22,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  if (variant === '1') ctx.scale(-1, 1);
  if (variant === '2') ctx.scale(.94, .81);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, x * scale, y * scale, sw * scale, sh * scale, left, top, w, h);
  if (type === 'archway') {
    ctx.fillStyle = '#392b20';
    ctx.fillRect(-32, -106, 64, 17);
    ctx.strokeStyle = '#bc9054';
    ctx.strokeRect(-32, -106, 64, 17);
  }
  ctx.restore();
  sprite.painted = true;
}
