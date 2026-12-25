import { combatCell, drawTurnHead, drawTurnCoat } from './directionalInk.js';
// The rig owns the pose. These layers only read solved joints, in world units.
// A small prefiltered sheet keeps brush strokes stable on sub-pixel camera pans.
// Fall back to the original paths in headless runs, ink silhouettes or on load errors.
function sheet(src) {
  if (typeof Image !== 'function') return null;
  const image = new Image();
  const layer = { image, small: null };
  image.onload = () => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    layer.small = canvas;
  };
  image.src = src;
  return layer;
}
const heads = sheet('./src/render/art/martial-heads.webp');
const frontier = sheet('./src/render/art/martial-frontier.webp');
const coats = sheet('./src/render/art/martial-coats.webp');
const guards = sheet('./src/render/art/martial-guards.webp');
const details = sheet('./src/render/art/martial-details.webp');
const ready = layer => layer?.image.complete && layer.image.naturalWidth > 0;

// The second hero view extends a little over its nominal cell. Keep the
// transparent seams outside the source rectangle even with linear sampling.
function stamp(ctx, layer, cell, x, y, width, height, fraction = 1) {
  const img = layer.small && width <= 40 ? layer.small : layer.image;
  const side = img.width / 4;
  const inset = side / 64;
  const shift = layer === details && cell === 9 ? side * 0.045 : 0;
  ctx.drawImage(img, (cell % 4) * side + inset + shift,
    Math.floor(cell / 4) * side + inset, side - 2 * inset, (side - 2 * inset) * fraction,
    x, y, width, height);
}

// Head atlas ID (12+ uses the frontier sheet), vest, shoulder, hem, head width,
// head height, horizontal neck registration, coat width. -1 keeps bespoke ink.
const wardrobe = {
  hero:               [0, 0, -1, 4, 53, 42, .604, 41],
  raider:             [1, 1,  0, 5, 30, 31, .53, 39],
  spearman:           [2, 2,  1, 6, 37, 36, .55, 42],
  archer:             [3, 3,  0, 5, 31, 32, .55, 37],
  general:            [4, 4,  2, 6, 40, 40, .56, 50],
  chiwei:             [5, 5, -1,10, 46, 39, .53, 36],
  shen:               [6, 6, -1, 7, 38, 37, .58, 45],
  yantuo:             [7, 7,  1, 6, 37, 37, .53, 51],
  xiewujiu:           [8, 8,  3,11, 34, 38, .51, 45],
  chile_windlord:     [9, 9,  2, 5, 36, 34, .55, 51],
  thunder_lord:      [10,10,  3, 6, 37, 37, .53, 52],
  liuqinglan:        [11,11, -1, 4, 35, 34, .56, 37],
  hookman:           [12, 2,  1, 4, 41, 35, .53, 39],
  shieldman:         [13, 2,  1, 6, 34, 33, .53, 45],
  monolith:          [14, 1,  0, 5, 31, 31, .53, 45],
  bomber:            [15, 3,  0, 5, 31, 31, .55, 40],
  vineguard:         [16,11, -1, 4, 33, 35, .56, 39],
  vine_hunter:       [16,11, -1, 4, 33, 35, .56, 39],
  dart_stalker:      [17,11, -1,-1, 32, 32, .48, 36],
  moss_brute:        [18,-1, -1,-1, 45, 43, .53, 51],
  steppe_scout:      [19, 3,  0, 5, 34, 33, .53, 39],
  steppe_mauler:     [20, 9,  1, 5, 39, 36, .55, 49],
  lasso_hunter:      [9,  1,  0, 5, 33, 31, .55, 39],
  thunder_halberdier:[21,10,  3, 6, 36, 36, .56, 43],
  magnet_bruiser:    [22,10,  3, 6, 38, 37, .56, 48],
};

// Profile texture U at the rear edge of each headpiece, indexed by head ID.
const nape = [
  0, .48, .50, .44, .53, .43, .46, .49, .46, .47, .52, .42,
  .43, .51, .44, .46, .46, .49, .50, .46, .47, .49, .52,
];

// The front portrait includes a trailing ribbon on the left. Its neck is at
// x=113, not at the centre of the 192px square. The rear cut starts 9px later.
// Use the same view for the collar, hat, sash and sleeves during texture load.
export function heroSuitReady(j) {
  if (combatCell('hero', j.direction)) return true;
  return ready(coats) && ready(guards) && ready(details) &&
    (j.frontBlend > .5 || j.backBlend > .5 || ready(heads));
}

// A change of attire must not swap the actor for the silhouette rig. Cache
// only the worn hat and scarf colours per view. The face remains untinted.
const hatColours = new WeakMap();
function dressedHead(layer, cell, palette) {
  if (!palette || palette.chestStyle === 'none' || typeof document === 'undefined') return null;
  let views = hatColours.get(palette);
  if (!views) {
    views = new Map();
    hatColours.set(palette, views);
  }
  if (views.has(cell)) return views.get(cell);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  stamp(pen, layer, cell, 0, 0, 128, 128);
  pen.globalCompositeOperation = 'source-atop';
  const colour = pen.createLinearGradient(0, 0, 0, 128);
  colour.addColorStop(0, palette.hatMid);
  colour.addColorStop(.35, palette.hatTop);
  colour.addColorStop(.52, 'transparent');
  colour.addColorStop(.73, 'transparent');
  colour.addColorStop(.84, palette.scarf);
  pen.fillStyle = colour;
  pen.globalAlpha = .64;
  pen.fillRect(0, 0, 128, 128);
  views.set(cell, canvas);
  return canvas;
}

export function paintHead(ctx, j, arch, f, sc, tilt, palette = null) {
  const viewCell = combatCell(arch, j.direction);
  if (viewCell) {
    drawTurnHead(ctx, viewCell, j.neck, sc, tilt, palette);
    return true;
  }
  const spec = wardrobe[arch];
  if (!spec) return false;
  const front = arch === 'hero' && j.frontBlend > .5;
  const back = arch === 'hero' && j.backBlend > .5;
  const layer = front || back ? details : spec[0] >= 12 ? frontier : heads;
  if (!ready(layer) || (arch === 'hero' && !heroSuitReady(j))) return false;
  const cell = back ? 9 : front ? 8 : spec[0] % 12;
  const width = front || back ? 51 : spec[4], height = spec[5];
  const neckU = front ? .594 : back ? .496 : spec[6];
  // Pivot the collar at the neck. Rotating about the middle of the hat used
  // to swing the lower edge off the shoulder during a forward lunge.
  const dx = (j.head.x - j.neck.x) / sc;
  const lift = (j.neck.y - j.head.y) / sc;
  const yaw = j.yaw ?? (front || back ? 0 : f);
  const reach = front || back ? 0 : Math.max(-2.5, Math.min(2.5, dx * .38));
  const turn = 1 - Math.abs(yaw);
  const oblique = (j.direction & 1) !== 0;
  const overlap = arch === 'hero' ? (back ? 8 : 7) : arch === 'moss_brute' ? 8 : 5.5;
  ctx.save();
  ctx.translate(j.neck.x + sc * reach, j.neck.y);
  const lean = oblique ? yaw * (front || back ? .14 : .045) : 0;
  ctx.rotate(Math.max(-.48, Math.min(.48, tilt + lean)));
  const profile = front || back ? 1 - Math.abs(yaw) * .08 : 1 - turn * .15;
  ctx.scale((front || back ? 1 : f) * sc * profile, sc);
  const nod = (arch === 'hero' ? (back ? 9.6 : 12.5) : 10.5) - lift;
  const left = -width * neckU, top = overlap + Math.max(-1.5, Math.min(2, nod * .35)) - height;
  const view = arch === 'hero' && dressedHead(layer, cell, palette);
  if (view) ctx.drawImage(view, left, top, width, height);
  else if (arch !== 'hero' && j.backBlend > .5) {
    // Project the rear hair / helmet panels around the nape. Use the character's
    // own atlas ink, with the seam on the neck, never over the visible cheek.
    const img = layer.small || layer.image;
    const side = img.width / 4;
    const pivot = side * nape[spec[0]];
    const sx = (cell % 4) * side + pivot, sy = Math.floor(cell / 4) * side;
    const half = width * .45;
    const bias = oblique ? Math.abs(yaw) * .17 : 0;
    const leftSpan = Math.min(side * .44, pivot - side / 64);
    const rightSpan = leftSpan * .80;
    ctx.drawImage(img, sx - leftSpan, sy + side / 64, leftSpan, side * .96875,
      -half * (1 + bias), top, half * (1 + bias) + .24, height);
    ctx.scale(-1, 1);
    ctx.drawImage(img, sx - rightSpan, sy + side / 64, rightSpan, side * .96875,
      -half * (.8 - bias), top, half * (.8 - bias) + .24, height);
  } else stamp(ctx, layer, cell, left, top, width, height);
  ctx.restore();
  return true;
}

export function paintCoat(ctx, j, arch, f, sc, flash) {
  const viewCell = combatCell(arch, j.direction);
  if (viewCell) {
    drawTurnCoat(ctx, viewCell, j.neck, j.pelvis, sc, flash, arch === 'hero');
    return true;
  }
  const spec = wardrobe[arch];
  if (!spec || spec[1] < 0 || !ready(coats)) return false;
  const front = arch === 'hero' && j.frontBlend > .5;
  const back = arch === 'hero' && j.backBlend > .5;
  if (arch === 'hero' && !heroSuitReady(j)) return false;
  const vertical = front || back;
  const dx = j.pelvis.x - j.neck.x, dy = j.pelvis.y - j.neck.y;
  const length = Math.hypot(dx, dy) / sc;
  const yaw = j.yaw ?? f;
  const width = spec[7] + (vertical ? 5 - 3 * Math.abs(yaw) : 3 * (1 - Math.abs(yaw)));
  ctx.save();
  if (arch === 'hero') {
    // Sleeve tops follow the shoulders while the lapels follow the spine.
    // Bridge the two under the scarf, even when a turning shoulder drops.
    ctx.fillStyle = flash > 0 ? '#6b2b22' : '#26262b';
    ctx.beginPath();
    ctx.moveTo(j.shNear.x - f * 5, j.shNear.y + 4);
    ctx.quadraticCurveTo(j.shNear.x - f * 7, j.shNear.y - 6, j.neck.x - f * 4, j.neck.y - 1);
    ctx.lineTo(j.neck.x + f * 4, j.neck.y - 1);
    ctx.quadraticCurveTo(j.shFar.x + f * 7, j.shFar.y - 6, j.shFar.x + f * 5, j.shFar.y + 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.translate(j.neck.x, j.neck.y);
  ctx.rotate(Math.atan2(-dx, dy));
  ctx.scale((vertical ? 1 : (j.paintSign || f)) * sc, sc);
  // Preserve the hit colour of the garment underneath.
  if (flash > 0) ctx.globalAlpha *= .52;
  // The wanderer's moving sash already supplies the waist. End the painted
  // coat at the belt, instead of leaving a second knot across the stomach.
  const hero = arch === 'hero';
  if (!hero && j.backBlend > .5) {
    // Turn the shoulder panels over the armholes and hide front-only buckles.
    const img = coats.small || coats.image, u = img.width / 4;
    const sx = (spec[1] % 4) * u, sy = Math.floor(spec[1] / 4) * u;
    const skew = yaw * (j.paintSign || f) * .08;
    const shoulder = width * .40, belt = width * .275;
    ctx.beginPath();
    ctx.moveTo(-shoulder, 3);
    ctx.quadraticCurveTo(0, -7, shoulder, 3);
    ctx.quadraticCurveTo(shoulder * .64, length * .55, belt, length + 4);
    ctx.quadraticCurveTo(0, length + 8, -belt, length + 4);
    ctx.quadraticCurveTo(-shoulder * .64, length * .55, -shoulder, 3);
    ctx.clip();
    for (const side of [-1, 1]) {
      const half = width * (.47 - side * skew);
      ctx.drawImage(img, sx + u * .295, sy + u * .025, u * .285, u * .94,
        -half, -3, half + .35, length + 9);
      ctx.scale(-1, 1);
    }
  } else {
    stamp(ctx, vertical ? details : coats, vertical ? (back ? 11 : 10) : spec[1],
      -width / 2, -3, width, length + (hero ? 3 : 10), hero ? (vertical ? .735 : .71) : 1);
  }
  ctx.restore();
  if (!hero && j.backBlend > .5) {
    // The raised pauldrons sit above the backplate, even with the wrists behind it.
    if (j.nearBehind) paintShoulder(ctx, j.shNear, j.elbowNear, f, sc, arch, true);
    paintShoulder(ctx, j.shFar, j.elbowFar, f, sc, arch, false);
  }
  return true;
}

// Bias the open side of the skirt towards the trailing knee. Its pivot stays
// under the belt even during a lunge. Follow the hero's simulated rear cloth.
export function paintHem(ctx, j, arch, f, sc, rear = null) {
  const panel = wardrobe[arch]?.[3];
  const layer = panel >= 10 ? guards : details;
  if (panel == null || panel < 0 || !ready(layer)) return;
  const heavy = panel === 6;
  const anchor = rear || j.kneeNear;
  const swing = (anchor.x - j.pelvis.x) * f / sc;
  const rise = Math.max(0, 27 - (anchor.y - j.pelvis.y) / sc);
  const width = heavy ? 42 : arch === 'hero' || panel >= 10 ? 53 : 44;
  const height = (heavy ? 36 : arch === 'hero' || arch === 'shen' || panel >= 10 ? 47 : 37) - Math.min(9, rise * .32);
  ctx.save();
  ctx.translate(j.pelvis.x, j.pelvis.y);
  if (arch === 'hero' && (j.frontBlend > .5 || j.backBlend > .5)) {
    // Both panels meet under the belt and open independently over the knees.
    // The single side-view panel has a long train, unsuitable for this view.
    for (let i = 0; i < 2; i++) {
      const knee = i ? j.kneeNear : j.kneeFar;
      const side = i ? f : -f;
      const forward = (knee.y - j.pelvis.y) / sc;
      const spread = (knee.x - j.pelvis.x) * side / sc;
      ctx.save();
      ctx.scale(side * sc, sc);
      ctx.rotate(Math.max(-.52, Math.min(.05, -.32 - (spread + 9) * .024)));
      stamp(ctx, layer, panel, -23, -6, 26, Math.min(43, Math.max(27, forward + 10)));
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  ctx.scale(f * sc, sc);
  ctx.rotate(Math.max(-.54, Math.min(.42, -(swing + (rear ? 4 : 0)) * .015)));
  stamp(ctx, layer, panel, -width * (heavy ? .58 : .74), -7, width, height);
  ctx.restore();
}

// Each segment turns around its proximal joint. The sleeve overlaps the
// elbow, but the cuff stops short of the grip. No change to IK or reach.
function segment(ctx, a, b, f, sc, cell, width, offset, above, below) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < sc) return;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(-dx, dy));
  ctx.scale(f * sc, sc);
  const projected = length / sc;
  const breadth = width * Math.min(1, .62 + projected * .032);
  const cap = Math.min(above, projected * .62);
  stamp(ctx, guards, cell, -breadth * offset, -cap, breadth, projected + cap + below);
  ctx.restore();
}

export function paintLeg(ctx, hip, knee, foot, f, sc, heavy, near) {
  if (!ready(guards)) return;
  const w = heavy ? 1.12 : 1;
  segment(ctx, hip, knee, f, sc, near ? 0 : 1, 34 * w, .5, 4, 5);
  segment(ctx, knee, foot, f, sc, heavy ? 7 : 6, 40 * w, .5, 6, 0);
}

// Called inside the original boot's pitch/pivot transform.
export function paintBoot(ctx, f, sc, heavy) {
  if (!ready(guards)) return;
  ctx.save();
  ctx.scale(f * sc, sc);
  stamp(ctx, guards, heavy ? 9 : 8, -8, -13.5, 24, 20);
  ctx.restore();
}

export function hasPaintedShoulder(arch) {
  return wardrobe[arch]?.[2] >= 0 && ready(details);
}

export function paintArm(ctx, shoulder, elbow, hand, f, sc, arch, near) {
  const spec = wardrobe[arch];
  if (!spec) return;
  const plate = spec[2];
  const elder = arch === 'shen';
  if (ready(guards)) {
    if (arch === 'hero' || elder || plate >= 0) {
      segment(ctx, shoulder, elbow, f, sc, elder ? 3 : 2, elder ? 34 : 29, .52, 7, 5);
    }
    if (!elder) segment(ctx, elbow, hand, f, sc, plate > 0 ? 5 : 4, 29, plate > 0 ? .516 : .545, 3, -1);
  }
  paintShoulder(ctx, shoulder, elbow, f, sc, arch, near);
}

function paintShoulder(ctx, shoulder, elbow, f, sc, arch, near) {
  const plate = wardrobe[arch]?.[2] ?? -1;
  if (plate < 0 || !ready(details)) return;
  const size = (arch === 'general' ? 28 : plate > 0 ? 25 : 21) * sc;
  ctx.save();
  ctx.translate(shoulder.x, shoulder.y);
  // Restrict the pauldron to a continuous arc, even with both arms overhead.
  const dx = shoulder.x - elbow.x;
  const dy = elbow.y - shoulder.y;
  ctx.rotate(.82 * dx / Math.max(sc, Math.hypot(dx, dy)));
  ctx.scale(near ? f : -f, 1);
  if (!near) ctx.globalAlpha *= .94;
  stamp(ctx, details, plate, -size * .53, -size * .41, size, size);
  ctx.restore();
}

// Local +Y follows the forearm. The knuckles straddle the solved grip, with
// a short overlapping wrist so that no disk floats beyond a foreshortened cuff.
export function paintHand(ctx, elbow, hand, f, sc, bare, near) {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(Math.atan2(elbow.x - hand.x, hand.y - elbow.y));
  ctx.scale((near ? f : -f) * sc, sc);
  ctx.fillStyle = bare ? '#b99070' : '#372e28';
  ctx.strokeStyle = '#1c1716';
  ctx.lineWidth = 1.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -4.6);
  ctx.lineTo(2.6, -4.6);
  ctx.lineTo(4, -.7);
  ctx.lineTo(3.2, 2.7);
  ctx.quadraticCurveTo(.4, 4.6, -2.8, 3.4);
  ctx.lineTo(-4, .4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = bare ? '#e4c5a0' : '#ae8b61';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-2.7, -2.8); ctx.lineTo(2.5, -3.4);
  ctx.moveTo(-2.8, .7); ctx.lineTo(-.4, -.6); ctx.lineTo(1.2, -.1);
  ctx.moveTo(.1, 2.3); ctx.lineTo(2.3, 1.6);
  ctx.stroke();
  ctx.restore();
}

// Riveted rim and central relief sit behind the shield break and guard effects.
export function paintShield(ctx, w, h, commander) {
  ctx.save();
  ctx.strokeStyle = commander ? '#bd8850' : '#8e7258';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(-w * .58, -h * .46);
  ctx.lineTo(w * .67, -h * .41);
  ctx.lineTo(w * .71, h * .37);
  ctx.lineTo(0, h * .50);
  ctx.lineTo(-w * .63, h * .38);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#d0ad78';
  ctx.beginPath();
  for (let row = -2; row <= 2; row++) {
    const y = row * h * .16;
    ctx.moveTo(-w * .5, y);
    ctx.arc(-w * .50, y, .95, 0, Math.PI * 2);
    ctx.moveTo(w * .58, y);
    ctx.arc(w * .58, y, .95, 0, Math.PI * 2);
  }
  ctx.fill();
  if (ready(details)) stamp(ctx, details, commander ? 2 : 1, -w * .66, -h * .27, w * 1.4, h * .57);
  ctx.restore();
}

export function paintMusician(ctx, f, bob, phase2, direction) {
  const viewCell = combatCell(phase2 ? 'qin_awakened' : 'qin', direction);
  if (viewCell) {
    const neck = { x: 0, y: bob - 51 };
    drawTurnCoat(ctx, viewCell, neck, { x: 0, y: bob - 30 }, 1, 0);
    drawTurnHead(ctx, viewCell, neck, 1, 0);
    return true;
  }
  if (!ready(frontier) || !ready(coats) || !ready(guards)) return false;
  ctx.save();
  ctx.translate(0, bob);
  ctx.scale(f, 1);
  stamp(ctx, coats, phase2 ? 11 : 6, -11, -50, 22, 26);
  stamp(ctx, frontier, 11, -12, -68, 22, 22);
  ctx.restore();
  return true;
}

// The qin is drawn in a separate, bobbing and rotated coordinate frame. Draw
// the wrist in that same frame. Project the shoulder back from body space so
// the sleeve follows the instrument through both phases and the dagger pose.
export function paintMusicianGrip(ctx, f, phase2, offsetY, pulse, dagger) {
  const angle = dagger ? .14 : .18;
  const c = Math.cos(angle), s = Math.sin(angle);
  ctx.save();
  ctx.scale(f, 1);
  for (let side = -1; side <= 1; side += 2) {
    const x = side * 7 - (dagger ? 15 : 3);
    const y = -44 - offsetY;
    const shoulder = { x: x * c - y * s, y: x * s + y * c };
    const elbow = { x: shoulder.x + side * 7, y: shoulder.y + (side > 0 ? 8 : 10) };
    const wrist = dagger
      ? { x: side > 0 ? -3 : -20, y: side > 0 ? 0 : -3 }
      : { x: side > 0 ? 12 : -10 + pulse * 2, y: side > 0 ? -2 : -2.5 + pulse * 1.8 };
    segment(ctx, shoulder, elbow, -side, .56, phase2 ? 2 : 3, 31, .5, 3, 6);
    segment(ctx, elbow, wrist, -side, .53, phase2 ? 2 : 3, 24, .5, 4, 0);
    paintHand(ctx, elbow, wrist, side, .54, true, true);
    if (!dagger) {
      ctx.strokeStyle = '#efd5b7';
      ctx.lineWidth = .9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(wrist.x, wrist.y); ctx.lineTo(wrist.x - side * 2, wrist.y + 2.9);
      ctx.moveTo(wrist.x - side, wrist.y); ctx.lineTo(wrist.x - side * 3.3, wrist.y + 2.1);
      ctx.stroke();
    }
  }
  ctx.restore();
}
