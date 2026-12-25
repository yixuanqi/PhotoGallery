// Each row has its own guard, handle centreline and tip. The grip is the
// origin in weapon space. Scale the two sides independently so foreshortening
// and different hilt lengths cannot shift a live blade's end point.
const steel = typeof Image === 'function' ? new Image() : null;
if (steel) steel.src = './src/render/art/ink-arsenal.webp';

// left, top, joint, tip, bottom, centre Y, tip Y, height in world units
const cuts = {
  wanderer: [21, 38, 281, 1223, 165, 103, 49, 15],
  dadao:    [23, 173, 327, 1219, 326, 254, 177, 15],
  dragon:   [ 6, 328, 270, 1248, 497, 426, 426, 23],
  jade:     [16, 499, 282, 1237, 650, 575, 576, 17],
  night:    [10, 651, 283, 1237, 795, 723, 658, 18],
  dagger:   [23, 798, 295, 714, 917, 855, 860, 13],
  spear:    [ 6, 921, 458, 1248, 1000, 963, 960, 12],
  halberd:  [ 6, 1007, 300, 1248, 1235, 1102, 1036, 42],
};

export function steelReady() {
  return !!steel && steel.complete && steel.naturalWidth > 0;
}

// Caller has already translated and rotated to the solved weapon pose.
export function paintSteel(ctx, name, blade, hilt, side = 1, scale = 1) {
  const [l, t, grip, tip, b, mid, endY, height] = cuts[name];
  const unit = steel.naturalWidth / 1254;
  const sy = height * scale / (b - t);
  const y = (t - mid) * sy;
  const h = height * scale;
  ctx.save();
  ctx.scale(1, side);
  ctx.drawImage(steel, l * unit, t * unit, (grip - l) * unit, (b - t) * unit,
    -hilt, y, hilt + .35, h);
  // Shear only the cutting side. Its tip projects to (blade, 0) even on a
  // curved, mirrored dao. Never touch the joints used for damage or parry.
  if (mid !== endY) ctx.transform(1, (mid - endY) * sy / blade, 0, 1, 0, 0);
  ctx.drawImage(steel, grip * unit, t * unit, (tip - grip) * unit, (b - t) * unit,
    0, y, blade, h);
  ctx.restore();
}

// Tapered reflections leave the engraved spine visible underneath the buff.
export function paintEdge(ctx, length, side, color, hot, rise = 3) {
  ctx.save();
  ctx.scale(1, side);
  if (hot) {
    ctx.globalAlpha *= .72;
    ctx.strokeStyle = hot;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, .4);
    ctx.quadraticCurveTo(length * .58, rise * 1.44, length, 0);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(7, 1.7);
  ctx.quadraticCurveTo(length * .58, rise * 2.1, length, 0);
  ctx.quadraticCurveTo(length * .59, rise * 2.1 + (hot ? 4 : 2.1), 7, 1.7);
  ctx.fill();
  ctx.restore();
}

const relics = typeof Image === 'function' ? new Image() : null;
if (relics) relics.src = './src/render/art/ink-relics.webp';

// Source pixels on the compact 576 x 384 atlas, followed by the grip's Y.
const shapes = {
  fan:     [  3,  40, 185, 120, 148],
  hook:    [195,  79, 187,  51,  97],
  sickle:  [394,  66, 176,  55,  98],
  maul:    [  3, 245, 184,  79, 285],
  axe:     [196, 242, 186,  90, 284],
  lantern: [430, 197, 102, 165, 277],
};

export function paintRelic(ctx, name, left, width, height) {
  if (!relics?.complete || !relics.naturalWidth) return false;
  const [x, y, w, h, pivotY] = shapes[name];
  ctx.drawImage(relics, x, y, w, h, left, (y - pivotY) * height / h, width, height);
  return true;
}
