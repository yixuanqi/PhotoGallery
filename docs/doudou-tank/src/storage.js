import { levels, lastLevel } from './levels.js';
const key = 'doudou.journey.v1';
const validLevel = (id) => Number.isInteger(id) && Object.hasOwn(levels, id);

export function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    if (!s || !validLevel(s.level) || !validLevel(s.unlocked) || s.unlocked < s.level)
      return null;
    // The original v1 ending stored level 3 itself. Resume on the new page.
    if (s.finished === true && s.level === 3 && s.unlocked === 3)
      return { level: 4, unlocked: 4, checkpoint: 0, progress: 0, skipped: [], finished: false };

    const { gates, maxCheckpoint } = levels[s.level];
    const validProgress =
      Number.isInteger(s.progress) && s.progress >= 0 && s.progress <= gates.length + 1;
    const checkpoint =
      (s.progress === undefined || s.progress === gates.length + 1) &&
      Number.isInteger(s.checkpoint) && s.checkpoint > 0 && s.checkpoint <= maxCheckpoint
        ? s.checkpoint
        : 0;
    return {
      level: s.level,
      unlocked: s.unlocked,
      checkpoint,
      ...(validProgress ? { progress: s.progress } : {}),
      ...(Array.isArray(s.skipped)
        ? {
            skipped: [...new Set(s.skipped)].filter(
              (i) => validProgress && Number.isInteger(i) && i >= 0 && i < s.progress && i < gates.length
            ),
          }
        : {}),
      finished: s.finished === true && s.level === lastLevel,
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
      if (!validLevel(id) || !this.save || id > this.save.unlocked) return false;
      // After the ending there is no unfinished journey to protect.
      this.replay = !this.save.finished;
      return true;
    },
    leaveReplay() {
      this.replay = false;
    },
    remember(g) {
      if (this.replay || !validLevel(g.level.id)) return;
      const level = g.won ? Math.min(lastLevel, g.level.id + 1) : g.level.id;
      this.save = {
        level,
        unlocked: Math.max(this.save?.unlocked || 1, level),
        checkpoint: g.won ? 0 : g.checkpoint,
        progress: g.won ? 0 : g.progress,
        skipped: g.won ? [] : [...g.skipped],
        finished: g.won && g.level.id === lastLevel,
      };
      this.storageOK = writeSave(this.save);
    },
  };
}
