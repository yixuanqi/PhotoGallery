const supportedModes = ['route', 'brake', 'slalom', 'hill', 'crawl', 'reverseBay', 'eight', 'circle', 'escapePit', 'descent'];

function resultFrom(state) {
  if (!state || !Number.isFinite(state.elapsedSeconds) || state.elapsedSeconds <= 0 ||
      !Number.isInteger(state.contacts) || state.contacts < 0) return null;
  const misses = state.misses ?? 0;
  if (!Number.isInteger(misses) || misses < 0) return null;
  const result = { elapsedSeconds: state.elapsedSeconds, contacts: state.contacts, misses };
  if (state.metrics && typeof state.metrics === 'object') {
    result.metrics = Object.fromEntries(Object.entries(state.metrics).filter(([,v]) => Number.isFinite(v)));
  }
  if (!state.brake) return result;
  const { startSpeedMps, stopDistanceM, stopSeconds } = state.brake;
  if (![startSpeedMps, stopDistanceM, stopSeconds].every(value => Number.isFinite(value) && value > 0)) return null;
  return { ...result, brake: { startSpeedMps, stopDistanceM, stopSeconds } };
}

function ranksBefore(candidate, prior) {
  if (candidate.contacts !== prior.contacts) return candidate.contacts < prior.contacts;
  if (candidate.misses !== prior.misses) return candidate.misses < prior.misses;
  // In precision trials, compare the measured errors before considering time.
  for (const field of ['edgeTouches','corrections','centreErrorM','yawErrorDeg','radiusErrorM',
    'speedStdMps','bodyHits','reverseM']) {
    const a = candidate.metrics?.[field], b = prior.metrics?.[field];
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) return a < b;
  }
  if (!candidate.brake) return candidate.elapsedSeconds < prior.elapsedSeconds;
  // Under constant deceleration d/v² is proportional to 1/a. Store the raw distance and speed too.
  const metric = ({ brake }) => brake.stopDistanceM / brake.startSpeedMps ** 2;
  return metric(candidate) < metric(prior);
}

export function createTrainingProgress(storage, key = 'rc-park-best-v1') {
  const results = new Map();
  try {
    const prior = JSON.parse(storage?.getItem(key) ?? '{}');
    for (const mode of supportedModes) {
      const result = resultFrom(prior?.[mode]);
      if (result && Boolean(result.brake) === (mode === 'brake')) results.set(mode, result);
    }
  } catch { /* A damaged or inaccessible local record starts empty. */ }

  return {
    get(mode) { return results.get(mode) ?? null; },
    save(state) {
      const { mode, status } = state;
      if (status !== 'complete' || state.interrupted || !supportedModes.includes(mode)) return;
      const candidate = resultFrom(state);
      if (!candidate || Boolean(candidate.brake) !== (mode === 'brake')) return;
      const prior = results.get(mode);
      if (prior && !ranksBefore(candidate, prior)) return;
      results.set(mode, candidate);
      try { storage?.setItem(key, JSON.stringify(Object.fromEntries(results))); }
      catch { /* Keep the in-session result when the browser forbids persistence. */ }
    }
  };
}
