window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const STORAGE_KEY = 'changbai_dongshi_v1_save';
  const SCHEMA_VER = 1;

  function canUseStorage() {
    try {
      const k = '__cb_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  // 将 Uint8Array (0/1) 压缩为紧凑十六进制位串，大幅减小 localStorage 占用
  function packBits(arr) {
    if (!arr || !arr.length) return '';
    let hex = '';
    for (let i = 0; i < arr.length; i += 4) {
      let nibble = 0;
      for (let b = 0; b < 4; b++) {
        if (i + b < arr.length && arr[i + b]) nibble |= (1 << b);
      }
      hex += nibble.toString(16);
    }
    return hex;
  }

  function unpackBits(hex, targetArr) {
    if (!hex || !targetArr || !targetArr.length) return 0;
    let count = 0;
    const len = targetArr.length;
    for (let i = 0; i < hex.length; i++) {
      const nibble = parseInt(hex[i], 16);
      if (isNaN(nibble)) continue;
      for (let b = 0; b < 4; b++) {
        const idx = i * 4 + b;
        if (idx >= len) break;
        const v = (nibble & (1 << b)) ? 1 : 0;
        targetArr[idx] = v;
        if (v) count++;
      }
    }
    return count;
  }

  function save(payload) {
    if (!canUseStorage() || !payload) return false;
    try {
      const wrapped = Object.assign({ v: SCHEMA_VER, savedAt: Date.now() }, payload);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(wrapped));
      return true;
    } catch (e) {
      return false;
    }
  }

  function load() {
    if (!canUseStorage()) return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.v !== SCHEMA_VER) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function clear() {
    if (!canUseStorage()) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function getSummary() {
    const data = load();
    if (!data || !data.gameplay) return null;
    const gp = data.gameplay;
    const unlocked = data.journal ? Object.keys(data.journal).filter(k => k !== '_rareIds').length : 0;
    const sceneNames = {
      valley: '红松木屋谷',
      lake: '冰瀑温泉谷',
      canyon: '熔岩大峡谷',
      summit: '天池环崖'
    };
    return {
      day: gp.day || 1,
      coins: typeof gp.coins === 'number' ? gp.coins : 45,
      unlocked,
      total: 12,
      sceneName: sceneNames[data.sceneId] || '红松木屋谷',
      savedAt: data.savedAt || 0
    };
  }

  NS.Save = {
    packBits,
    unpackBits,
    save,
    load,
    clear,
    hasSave: () => !!getSummary(),
    getSummary
  };
})(window.Changbai2D);
