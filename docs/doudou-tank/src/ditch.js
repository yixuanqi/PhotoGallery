// Longitudinal profile of the wooden ramp.
export function slope(x) {
  return -1.42 * Math.max(0, Math.min(1, (x + 7.65) / 5.1));
}
