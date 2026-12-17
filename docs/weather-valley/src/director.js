// director.js — 带 seq 幂等控制与异步时间轴编排的导演指令消费器（支持 wait/settle 微电影过渡与状态快照恢复）
(function (global) {
  'use strict';

  let lastSeq = -1;
  let hydratedFromSnapshot = false;
  let activeRunToken = 0;

  function sleep(ms, token) {
    return new Promise((resolve) => {
      const delay = Math.max(0, Math.min(10000, Number(ms) || 0));
      setTimeout(() => resolve(token === activeRunToken), delay);
    });
  }

  function waitUntilSettled(api, timeoutMs, token) {
    const limit = Math.max(300, Math.min(6000, Number(timeoutMs) || 2600));
    const start = performance.now();
    return new Promise((resolve) => {
      function tick() {
        if (token !== activeRunToken) {
          resolve(false);
          return;
        }
        const elapsed = performance.now() - start;
        if (elapsed >= 220 && typeof api.isSceneSettled === 'function' && api.isSceneSettled()) {
          resolve(true);
          return;
        }
        if (elapsed >= limit) {
          resolve(true);
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  async function runTimeline(api, cmds, narration, seq, token) {
    if (narration) {
      api.showNarration(narration);
    }

    for (let i = 0; i < cmds.length; i++) {
      if (token !== activeRunToken) return;
      const cmd = cmds[i];
      if (!cmd || !cmd.op) continue;

      switch (cmd.op) {
        case 'set_season':
          api.setSeason(cmd.value);
          break;
        case 'set_time_of_day': {
          const phase = typeof cmd.value === 'string' ? cmd.value : (cmd.value && cmd.value.time_of_day);
          if (phase && api.setTimeOfDay) api.setTimeOfDay(phase);
          break;
        }
        case 'set_day_night':
          api.setDayNight(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.isNight : cmd.value));
          break;
        case 'set_weather':
          api.setWeather(cmd.value);
          break;
        case 'release_weather_lock':
          if (api.releaseWeatherLock) api.releaseWeatherLock();
          break;
        case 'camera_move':
          api.moveCamera(cmd.value);
          break;
        case 'cinema_tour':
          api.setCinemaTour(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.enabled : cmd.value));
          break;
        case 'trigger_event': {
          const ev = typeof cmd.value === 'string' ? cmd.value : (cmd.value && cmd.value.event);
          const cnt = cmd.value && typeof cmd.value === 'object' ? cmd.value.count : undefined;
          const keepCam = !!(cmd.value && typeof cmd.value === 'object' && cmd.value.keep_camera);
          if (ev && api.triggerEvent) api.triggerEvent(ev, cnt, { keepCamera: keepCam });
          break;
        }
        case 'wait': {
          const dur = cmd.value && typeof cmd.value === 'object' ? cmd.value.duration_ms : Number(cmd.value);
          const ok = await sleep(dur || 1000, token);
          if (!ok) return;
          break;
        }
        case 'settle': {
          const timeout = cmd.value && typeof cmd.value === 'object' ? cmd.value.timeout_ms : 2600;
          const ok = await waitUntilSettled(api, timeout, token);
          if (!ok) return;
          break;
        }
        case 'launch_lanterns':
          api.launchLanterns();
          break;
        case 'trigger_lightning':
          api.triggerLightning();
          break;
        case 'spawn_cloud':
          api.spawnCloud(cmd.value || {});
          break;
        case 'toggle_audio':
          api.setAudioEnabled(!!(cmd.value && typeof cmd.value === 'object' ? cmd.value.on : cmd.value));
          break;
        case 'trigger_wonder_preset':
          api.triggerWonderPreset(typeof cmd.value === 'string' ? cmd.value : (cmd.value && cmd.value.id));
          break;
        case 'open_postcard': {
          // 拍明信片前若尚未等待镜头/天色就绪，自动短暂等待稳定避免拍到切景前旧画面
          const ok = await waitUntilSettled(api, 1800, token);
          if (!ok) return;
          api.openPostcardPreview(
            typeof cmd.value === 'string'
              ? cmd.value
              : (cmd.value && cmd.value.caption) || narration || ''
          );
          break;
        }
        default:
          break;
      }
    }

    if (token === activeRunToken && typeof directorObj.onSeqApplied === 'function') {
      try {
        directorObj.onSeqApplied(seq);
      } catch (e) {}
    }
  }

  function applyDirectorPayload(payload) {
    const api = global.WeatherValleyAPI;
    if (!api || !payload || typeof payload !== 'object') return false;

    if (Array.isArray(payload.unlocked_wonders) && payload.unlocked_wonders.length > 0) {
      api.importUnlockedWonders(payload.unlocked_wonders);
    }

    if (typeof payload.seq !== 'number') {
      if (payload.narration) api.showNarration(payload.narration);
      return false;
    }

    const cmds = Array.isArray(payload.commands) ? payload.commands : [];

    // 首次挂载且服务端尚无未消费命令时，用持久化 world_snapshot 恢复场景状态（防止切面板丢态）
    if (!hydratedFromSnapshot && cmds.length === 0 && payload.world_snapshot && lastSeq < 0) {
      hydratedFromSnapshot = true;
      lastSeq = Math.max(lastSeq, payload.seq);
      if (typeof api.restoreWorldSnapshot === 'function') {
        api.restoreWorldSnapshot(payload.world_snapshot);
      }
      return true;
    }

    if (payload.seq <= lastSeq) {
      return false; // 幂等：忽略已应用或过期包
    }

    hydratedFromSnapshot = true;
    lastSeq = payload.seq;

    if (cmds.length === 0) {
      if (payload.narration) api.showNarration(payload.narration);
      if (typeof directorObj.onSeqApplied === 'function') {
        try {
          directorObj.onSeqApplied(payload.seq);
        } catch (e) {}
      }
      return true;
    }

    activeRunToken += 1;
    const myToken = activeRunToken;
    runTimeline(api, cmds, payload.narration || '', payload.seq, myToken);
    return true;
  }

  function runLocalSequence(commands, narration = '') {
    const api = global.WeatherValleyAPI;
    if (!api || !Array.isArray(commands) || commands.length === 0) return false;
    activeRunToken += 1;
    const myToken = activeRunToken;
    runTimeline(api, commands, narration, lastSeq, myToken);
    return true;
  }

  function getLastSeq() {
    return lastSeq;
  }

  const directorObj = {
    applyDirectorPayload,
    runLocalSequence,
    getLastSeq,
    onSeqApplied: null,
  };

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.director = directorObj;
})(window);
