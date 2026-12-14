// Never hydrate gameplay, preferences or discoveries from another account on this device.
// Reopening uses the authenticated Kit state. Guests start a new ephemeral session.
(function (global) {
  'use strict';
  const memory = new Map();
  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.safeStorage = {
    getItem(key) { return memory.get(key) ?? null; },
    setItem(key, value) { memory.set(key, String(value)); },
    removeItem(key) { memory.delete(key); },
    getJSON(key, fallback = null) {
      try { return JSON.parse(memory.get(key)); } catch { return fallback; }
    },
    setJSON(key, obj) {
      try { memory.set(key, JSON.stringify(obj)); } catch {}
    },
    clear() { memory.clear(); }
  };
})(window);
