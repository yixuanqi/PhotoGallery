const KEY = 'steam-isles.trial.v1';

export function readRecord(storage) {
  try {
    const value = JSON.parse((storage ?? localStorage).getItem(KEY));
    return Number.isFinite(value?.best) && value.best > 0 ? value.best : null;
  } catch { return null; }
}

export function finish(time, storage) {
  if (!Number.isFinite(time) || time <= 0) return false;
  try {
    const best = Math.min(time, readRecord(storage) ?? Infinity);
    (storage ?? localStorage).setItem(KEY, JSON.stringify({best}));
    return true;
  } catch { return false; }
}
