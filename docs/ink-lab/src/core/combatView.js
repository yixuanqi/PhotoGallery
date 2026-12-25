// CSS pixels describe the visible world. DPR only sets the backing store.
export function worldScale(w, h) {
  if (w < h) return Math.max(0.42, w / 740, h / 1650);
  return Math.max(0.42, w / 1680, h / 1024, Math.min(w / 1280, h / 720));
}

const bounded = (x, min, max) => Math.max(min, Math.min(max, x));

// Called on resize only. The compass and the boss bar share the free slot.
export function layoutCombatHud(w, h, touch, inset) {
  const compact = h <= 540 || w <= 960;
  const left = Math.max(compact ? 10 : 18, inset.left);
  const right = w - Math.max(12, inset.right);
  const heroWidth = Math.min(compact ? 248 : 308, right - left - (touch ? 95 : 0));
  const start = left + heroWidth + 10;
  const end = right - (touch ? 96 : 0);
  const stacked = end - start < 204;
  const x = stacked ? left : start;
  const width = (stacked ? right : end) - x;
  const barWidth = Math.min(compact ? 310 : 460, width);
  const center = bounded(w / 2, x + barWidth / 2, x + width - barWidth / 2);
  const y = Math.max(inset.top, compact ? 8 : 14) + (stacked ? 112 : 0);
  return { x, width, y, center, barWidth, heroWidth, stacked };
}

// A previous encounter can remain awake when a travel/warp has completed.
// Only fade camera influence, leaving combat state and AI untouched.
export function bossCameraWeight(hero, boss) {
  if (!hero || !boss?.awake || boss.animState === 'dead' || boss.yielded || boss.standDown) return 0;
  const gap = Math.hypot(hero.x - boss.x, hero.y - boss.y);
  return bounded((1050 - gap) / 200, 0, 1);
}

// Clamp only the presentation camera. Combat, navigation and terrain never use
// this center. Keep room for the upper silhouette and telegraphs on both sides.
export function combatView(w, h, x, y, zoom, hero, target, cliff, top, touch, prevZoom, dt) {
  const hy = hero.y - (hero.terrainZ || 0) * cliff;
  let tx = target ? target.x : hero.x;
  let ty = target ? target.y - (target.terrainZ || 0) * cliff : hy;
  const dx = tx - hero.x, dy = ty - hy;
  const distance = Math.hypot(dx, dy);
  // A distant or retreating boss should not pull the player out of view.
  if (distance > 850) {
    const influence = 850 / distance * bounded((1050 - distance) / 200, 0, 1);
    tx = hero.x + dx * influence;
    ty = hy + dy * influence;
  }
  const foot = touch ? Math.min(h * 0.21, 116) : 36;
  const head = Math.min(h * 0.3, top);
  const pad = Math.min(w * 0.1, 50);
  const fit = Math.min(zoom, (w - 2 * pad) / (Math.abs(tx - hero.x) + 166),
    (h - head - foot) / (Math.abs(ty - hy) + 168));
  const z = Math.max(0.30, Math.min(fit, prevZoom > 0
    ? prevZoom + (zoom - prevZoom) * Math.min(1, dt * 6) : zoom));
  const side = (w / 2 - pad) / z - 83;
  const up = (h / 2 - head) / z - 125;
  const down = (h / 2 - foot) / z - 43;
  // If even the minimum zoom cannot contain the pair, prioritize the hero.
  x = bounded(bounded(x, tx - side, tx + side), hero.x - side, hero.x + side);
  y = bounded(bounded(y, ty - down, ty + up), hy - down, hy + up);
  return { x, y, zoom: z };
}
