// Source masks are isolated ink washes. Tint at decode time / first use,
// keeping the scrolling layers independent of the terrain and gameplay RNG.
const plate = typeof Image === 'function' ? new Image() : null;
if (plate) plate.src = './src/render/art/sky-ink.webp';

const tints = {
  mist: [0, '#e0efeb'], cloud: [1, '#1b2534'], silt: [2, '#ffce84'],
  spray: [2, '#ecf8ff'], rain: [1, '#15263b'], moon: [0, '#99cde1'],
};
const brushes = new Map();
export function skyBrush(name) {
  if (!plate?.complete || !plate.naturalWidth || !tints[name]) return null;
  if (brushes.has(name)) return brushes.get(name);
  const [row, color] = tints[name];
  const stamp = document.createElement('canvas');
  stamp.width = 600;
  stamp.height = 200;
  const c = stamp.getContext('2d');
  c.drawImage(plate, 0, row * 240, 720, 240, 0, 0, 600, 200);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, 600, 200);
  brushes.set(name, stamp);
  return stamp;
}

// Integrating wind avoids a jump in cloud and particle position after a gust.
// Phase is local to this renderer. No game clock or combat state is modified.
export function createSkyMotion() {
  let last = null;
  const wind = { x: 0, y: 0, age: 0, fall: 0, snow: 0 };
  return (time, weather) => {
    const dt = last === null ? 0 : Math.max(0, Math.min(.08, time - last));
    last = time;
    const speed = weather?.windSpeed ?? .92;
    wind.age += dt;
    wind.x += dt * (weather?.windDirX ?? -1) * (18 + speed * 23);
    wind.y += dt * (weather?.windDirY ?? .1) * (12 + speed * 12);
    wind.fall += dt * (680 + (weather?.stormIntensity || 0) * 260);
    wind.snow += dt * (88 + speed * 32);
    return wind;
  };
}

export function combatInView(hero, enemies) {
  if (!hero) return false;
  if (hero.combat?.activeMove) return true;
  for (const e of enemies) {
    if (!e || e.hiddenMigrated || e.animState === 'dead' || e.hp <= 0) continue;
    if (e.alertState !== 'combat' && !e.combat?.activeMove) continue;
    if (Math.abs(e.x - hero.x) < 760 && Math.abs(e.y - hero.y) < 520) return true;
  }
  return false;
}

// Atmospheric accents stay near the frame. Stronger ribbons are on the
// ground pass, behind combatants. Small flecks are submitted in one path.
export function paintAir(ctx, w, h, timeId, state, wind, focus) {
  const { fogDensity: fog, rainIntensity: rain, sandIntensity: sand, snowIntensity: snow } = state;
  const night = timeId === 'night';
  const dawn = timeId === 'dawn';
  const damp = Math.max(fog, rain, snow);
  const energy = Math.max(sand, damp);
  const strength = 1 - focus * .78;
  const v = wind.age;
  const sign = state.windDirX > 0 ? -1 : 1;
  const main = skyBrush(sand > .1 ? 'silt' : snow > .1 ? 'spray' : night ? 'moon' : 'mist');
  const top = skyBrush(rain > .15 ? 'rain' : sand > .1 ? 'silt' : night ? 'moon' : 'mist');
  ctx.save();
  const drift = Math.sin(wind.x * .006);
  if (main && top) {
    // A low rolling bank and a higher, much slower veil at the opposite edge.
    ctx.globalAlpha = strength * (.06 + (dawn ? .12 : 0) + .51 * fog + .55 * sand + .32 * snow);
    ctx.drawImage(main, w * (-.47 + drift * .29), h * (.59 + .034 * Math.sin(v * .42)), w * 1.27, h * .45);
    ctx.globalAlpha = strength * (.07 + .34 * energy + (dawn ? .07 : 0));
    ctx.drawImage(top, w * (.23 - .17 * drift), h * (-.23 + .03 * Math.sin(v * .22)), w * 1.13, h * .50);
    if (energy > .14) {
      ctx.save();
      ctx.translate(w * (.95 - .24 * drift), h * (.88 + .04 * Math.cos(v * .32)));
      ctx.scale(-sign, 1);
      ctx.globalAlpha = strength * (.40 * fog + .36 * sand + .26 * snow + .10 * rain);
      ctx.drawImage(main, -w * .48, -h * .22, w * 1.02, h * .34);
      ctx.restore();
    }
  }
  if (energy < .35 && focus < .85) {
    const light = night ? '#ffdf86' : timeId === 'wind' ? '#fffdf4' : '#fff0b7';
    ctx.fillStyle = light;
    ctx.globalAlpha = strength * (night ? .79 : .55) * (1 - energy);
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const f = (i * .618033989 + wind.x * (.00052 + .00013 * (i % 4))) % 1;
      const x = (f < 0 ? 1 + f : f) * w;
      const y = ((i * .343781 + 1 + .035 * Math.sin(v * .74 + i)) % 1) * h;
      const r = (.72 + (i % 5) * .22) * (.56 + .44 * Math.sin(v * 1.62 + i * 17));
      if (r < .35 || (x > .28*w && x < .72*w && y > .23*h && y < .72*h)) continue;
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r * 1.8, x + r, y - .3);
      ctx.quadraticCurveTo(x, y + r * 1.5, x - r, y);
    }
    ctx.fill();
  }
  ctx.restore();
}

// A clear ellipse for the camera centre plus the actual projected player
// (the two can separate during lock-on, knockback and camera easing).
export function inActionArea(x, y, w, h, px, py) {
  const u = (x - w * .5) / w, v = (y - h * .48) / h;
  const dx = (x - px) / w, dy = (y - py) / h;
  return u * u * 10 + v * v * 9 < 1 || dx * dx * 37 + dy * dy * 16 < 1;
}
