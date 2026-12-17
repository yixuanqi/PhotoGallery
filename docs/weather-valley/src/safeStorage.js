// safeStorage.js — TRAE MCP App 沙箱安全存储层（opaque origin 下 localStorage 抛 SecurityError 时自动降级内存 Map）
(function (global) {
  'use strict';

  const memory = new Map();

  const safeStorage = {
    getItem(key) {
      try {
        if (global.localStorage) {
          const val = global.localStorage.getItem(key);
          if (val !== null) return val;
        }
      } catch (e) {}
      return memory.has(key) ? memory.get(key) : null;
    },
    setItem(key, value) {
      const str = String(value);
      memory.set(key, str);
      try {
        if (global.localStorage) {
          global.localStorage.setItem(key, str);
        }
      } catch (e) {}
    },
    removeItem(key) {
      memory.delete(key);
      try {
        if (global.localStorage) {
          global.localStorage.removeItem(key);
        }
      } catch (e) {}
    },
    getJSON(key, fallback = null) {
      const raw = this.getItem(key);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    setJSON(key, obj) {
      try {
        this.setItem(key, JSON.stringify(obj));
      } catch (e) {}
    },
  };

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.safeStorage = safeStorage;
})(window);
