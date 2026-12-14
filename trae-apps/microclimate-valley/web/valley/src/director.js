// director.js — 仅在整组同步指令执行成功后确认序号。
(function (global) {
  'use strict';

  let lastSeq = -1;

  function applyDirectorPayload(payload) {
    const api = global.WeatherValleyAPI;
    if (!api || !payload || typeof payload !== 'object') return false;

    if (Array.isArray(payload.unlocked_wonders) && payload.unlocked_wonders.length > 0) {
      api.importUnlockedWonders(payload.unlocked_wonders);
    }

    if (!Number.isSafeInteger(payload.seq) || payload.seq < 0) {
      if (payload.narration) api.showNarration(payload.narration);
      return false;
    }
    if (payload.seq <= lastSeq) {
      return false; // 幂等：忽略已应用或过期包
    }
    if (!Array.isArray(payload.commands)) return false;
    const cmds = payload.commands;
    for (let i = 0; i < cmds.length; i++) {
      const cmd = cmds[i];
      if (!cmd || !cmd.op) return false;
      let result;
      switch (cmd.op) {
        case 'set_season':
          result = api.setSeason(cmd.value);
          break;
        case 'set_day_night':
          result = api.setDayNight(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.isNight : cmd.value));
          break;
        case 'set_weather':
          result = api.setWeather(cmd.value);
          break;
        case 'camera_move':
          result = api.moveCamera(cmd.value);
          break;
        case 'cinema_tour':
          result = api.setCinemaTour(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.enabled : cmd.value));
          break;
        case 'launch_lanterns':
          result = api.launchLanterns();
          break;
        case 'trigger_lightning':
          result = api.triggerLightning();
          break;
        case 'spawn_cloud':
          result = api.spawnCloud(cmd.value || {});
          break;
        case 'toggle_audio':
          result = api.setAudioEnabled(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.on : cmd.value));
          break;
        case 'trigger_wonder_preset':
          result = api.triggerWonderPreset(typeof cmd.value === 'string' ? cmd.value : (cmd.value && cmd.value.id));
          break;
        case 'open_postcard':
          result = api.openPostcardPreview(typeof cmd.value === 'string' ? cmd.value : (cmd.value && cmd.value.caption) || payload.narration || '');
          break;
        default:
          return false;
      }
      if (result === false) return false;
    }

    if (payload.narration) {
      api.showNarration(payload.narration);
    }
    lastSeq = payload.seq;
    return true;
  }

  function getLastSeq() {
    return lastSeq;
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.director = {
    applyDirectorPayload,
    getLastSeq,
  };
})(window);
