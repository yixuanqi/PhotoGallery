export const STEP_MS = 1000 / 60;

// Ignore rounding residue at the end of a timer only. Strike windows, combo
// thresholds and swept weapon tests keep the original, unrounded progress.
export const timerExpired = (elapsed, duration) => duration - elapsed <= 1e-10;

// Simulation and paint have independent phases. Keep the fractional remainder
// on 90/120/144 Hz panels and when presenting 45 frames on a 60 Hz display.
export function createCombatClock() {
  let debt = 0;
  let paintDebt = 0;
  let elapsed = 0;
  let interpolate = 0;
  const tick = { steps: 0, present: false, interval: 0, alpha: 1 };
  return (delta, fps = 60) => {
    const ms = Math.max(0, Math.min(delta, 3 * STEP_MS));
    const period = 1000 / fps;
    debt += ms;
    elapsed += ms;
    paintDebt += ms;
    // RAF timestamps can be rounded to 0.1 or 1 ms.
    tick.steps = Math.min(3, Math.floor((debt + 0.55) / STEP_MS));
    debt -= tick.steps * STEP_MS;
    tick.present = tick.steps > 0 && paintDebt + 0.55 >= period;
    if (tick.present) {
      paintDebt -= Math.floor((paintDebt + 0.55) / period) * period;
      tick.interval = elapsed;
      elapsed = 0;
    }
    // Avoid toggling camera lag every other frame on a 90 Hz panel. At an
    // integer cadence use the latest camera sample with no added delay.
    if (tick.present) {
      interpolate = debt > 1.5 ? 180 : Math.max(0, interpolate - tick.interval);
      tick.alpha = interpolate ? Math.max(0, debt / STEP_MS) : 1;
    }
    return tick;
  };
}
