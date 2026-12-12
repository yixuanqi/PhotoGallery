import { levels } from './levels.js';
const key = 'doudou.journey.v1';
export function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    if (!s || ![1, 2, 3].includes(s.level) || ![1, 2, 3].includes(s.unlocked) || s.unlocked < s.level)
      return null;
    return {
      level: s.level,
      unlocked: s.unlocked,
      checkpoint: Number(s.level > 1 && s.checkpoint === 1),
      ...(Number.isInteger(s.progress) &&
      s.progress >= 0 &&
      s.progress <= levels[s.level].gates.length + 1
        ? { progress: s.progress }
        : {}),
      ...(Array.isArray(s.skipped)
        ? {
            skipped: s.skipped.filter(
              (i) => Number.isInteger(i) && i >= 0 && i < s.progress && i < levels[s.level].gates.length
            ),
          }
        : {}),
      finished: s.finished === true && s.unlocked === 3,
    };
  } catch {
    return null;
  }
}
export function writeSave(save) {
  try {
    localStorage.setItem(key, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

// A selected chapter uses the live game's checkpoints for R and retry.
// Only a main journey may replace the persistent checkpoint (or its memory fallback).
export function createJourney() {
  return {
    save: readSave(),
    replay: false,
    storageOK: true,
    select(id) {
      if (!levels[id] || !this.save || id > this.save.unlocked) return false;
      // After the ending there is no unfinished journey to protect.
      this.replay = !this.save.finished;
      return true;
    },
    leaveReplay() {
      this.replay = false;
    },
    remember(g) {
      if (this.replay) return;
      const level = g.won ? Math.min(3, g.level.id + 1) : g.level.id;
      this.save = {
        level,
        unlocked: Math.max(this.save?.unlocked || 1, level),
        checkpoint: g.won ? 0 : g.checkpoint,
        progress: g.won ? 0 : g.progress,
        skipped: g.won ? [] : [...g.skipped],
        finished: g.won && g.level.id === 3,
      };
      this.storageOK = writeSave(this.save);
    },
  };
}
