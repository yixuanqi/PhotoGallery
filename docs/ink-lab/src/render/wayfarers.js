// Each cell is a complete seated figure or group. Keep the foot anchor independent
// of the collision / interaction coordinates used by the world.
const groups = new Map([
  ['ref_plateau_west',  [1, 68]],
  ['ref_south_bridge',  [2, 75]],
  ['ref_west_salt',     [4, 62]],
  ['ref_north_steles',  [2, 76]],
  ['ref_east_granary',  [3, 64]],
  ['ref_sw_shoal',      [5, 63]],
]);
const sheet = typeof Image === 'function' ? new Image() : null;
if (sheet) sheet.src = './src/render/art/wayfarers.webp';

function drawFigure(ctx, cell, x, footY, size) {
  if (!sheet?.naturalWidth || !sheet.complete) return false;
  const side = sheet.naturalWidth / 3;
  ctx.drawImage(sheet, (cell % 3) * side, Math.floor(cell / 3) * side, side, side,
    x - size / 2, footY - size, size, size);
  return true;
}

export function drawTeaKeeper(ctx, silhouetteOnly) {
  ctx.save();
  ctx.fillStyle = 'rgba(32,17,8,0.35)';
  ctx.beginPath();
  ctx.ellipse(31, 2, 26, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (silhouetteOnly || !drawFigure(ctx, 0, 28, 6, 68)) {
    // Ink flash and first frame before the atlas has decoded.
    ctx.fillStyle = '#211b16';
    ctx.beginPath();
    ctx.arc(29, -44, 8, 0, Math.PI * 2);
    ctx.moveTo(26, -39);
    ctx.quadraticCurveTo(40, -42, 44, -19);
    ctx.lineTo(49, 0); ctx.lineTo(35, -3); ctx.lineTo(29, -17);
    ctx.lineTo(16, 0); ctx.lineTo(9, 0); ctx.lineTo(17, -24);
    ctx.lineTo(22, -28); ctx.lineTo(6, -31); ctx.lineTo(5, -36);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawWayfarers(ctx, eventId) {
  const group = groups.get(eventId);
  return Boolean(group && drawFigure(ctx, group[0], 0, 5, group[1]));
}
