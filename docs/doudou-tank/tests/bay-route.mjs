// Each entry is a keyboard press and physical steps at 120 Hz. No state edits.
export const shore = [['W', 1750]];
export const stop = ['', 60];
export const climb = [['W', 122], stop, ['A', 70], stop, ['W', 250], stop, ['D', 70], stop];
export const descend = [['D', 70], stop, ['W', 250], stop, ['A', 70], stop];
export const hill = [
  ...climb, ['W', 720], ['', 380], ['W', 176], stop,
  ...descend, ['W', 760],
];
