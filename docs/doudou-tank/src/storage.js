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
