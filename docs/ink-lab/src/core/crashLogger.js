// 《赤沙悬墨》本地持久化崩溃与运行日志器（零外部依赖，兼容 file:// 与 http://）
// 功能：
// 1) 自动拦截 window.error、unhandledrejection 与主循环 frame() 异常并持久化写入 localStorage；
// 2) 每 12 秒记录一次运行心跳（坐标/流域/FPS/Canvas 显存块数/JS 堆内存），下次启动若发现上次未正常 pagehide，
//    自动判定为浏览器标签页硬闪退（OOM / GPU Crash）并保留闪退前最后快照；
// 3) 提供一键导出 .log 文本文件、复制到剪贴板与清空日志功能，并暴露 window.__inkCrashLog。

const STORAGE_KEY = 'chisha_xuanmo_crash_log_v1';
const MAX_LOGS = 160;
const ERROR_THROTTLE_MS = 1800;

function nowIso() {
  try {
    return new Date().toISOString();
  } catch (_) {
    return String(Date.now());
  }
}

function safeFormatError(err) {
  if (!err) return { message: 'Unknown error', stack: '' };
  if (typeof err === 'string') return { message: err, stack: '' };
  return {
    message: err.message || String(err),
    stack: typeof err.stack === 'string' ? err.stack.slice(0, 1200) : '',
  };
}

function sampleJsHeapMB() {
  try {
    const m = typeof performance !== 'undefined' && performance.memory;
    if (!m || !Number.isFinite(m.usedJSHeapSize)) return null;
    return {
      usedMB: Number((m.usedJSHeapSize / (1024 * 1024)).toFixed(1)),
      totalMB: Number((m.totalJSHeapSize / (1024 * 1024)).toFixed(1)),
      limitMB: Number((m.jsHeapSizeLimit / (1024 * 1024)).toFixed(1)),
    };
  } catch (_) {
    return null;
  }
}

function readStore() {
  const empty = {
    version: 1,
    sessionActive: false,
    lastSessionId: null,
    lastHeartbeat: null,
    entries: [],
  };
  try {
    if (typeof localStorage === 'undefined') return empty;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      version: 1,
      sessionActive: Boolean(parsed.sessionActive),
      lastSessionId: parsed.lastSessionId || null,
      lastHeartbeat: parsed.lastHeartbeat || null,
      entries: Array.isArray(parsed.entries) ? parsed.entries.slice(-MAX_LOGS) : [],
    };
  } catch (_) {
    return empty;
  }
}

function writeStore(store) {
  try {
    if (typeof localStorage === 'undefined') return false;
    if (store.entries.length > MAX_LOGS) {
      store.entries = store.entries.slice(-MAX_LOGS);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch (_) {
    // 发生配额溢出时自动裁剪一半旧日志再试一次
    try {
      store.entries = store.entries.slice(-Math.floor(MAX_LOGS * 0.5));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (_e2) {
      return false;
    }
  }
}

export function createCrashLogger() {
  const sessionId = `S${Date.now().toString(36).toUpperCase()}`;
  const store = readStore();
  let detectedPreviousHardCrash = false;
  let previousCrashSnapshot = null;
  let lastThrottleKey = '';
  let lastThrottleTime = 0;
  let telemetryProvider = null;

  function appendEntry(level, tag, message, extra = null) {
    const entry = {
      t: nowIso(),
      sid: sessionId,
      level,
      tag,
      msg: String(message || '').slice(0, 420),
    };
    if (extra) entry.extra = extra;
    store.entries.push(entry);
    if (store.entries.length > MAX_LOGS) {
      store.entries.splice(0, store.entries.length - MAX_LOGS);
    }
    writeStore(store);
    return entry;
  }

  // 检测上次会话是否未正常触发 pagehide/beforeunload（疑似浏览器 OOM / GPU 标签页闪退）
  if (store.sessionActive && store.lastSessionId && store.lastSessionId !== sessionId) {
    detectedPreviousHardCrash = true;
    previousCrashSnapshot = store.lastHeartbeat || null;
    appendEntry(
      'WARN',
      'HARD_CRASH_SUSPECTED',
      `检测到上次会话(${store.lastSessionId})异常中断（疑似标签页内存/显存闪退）`,
      previousCrashSnapshot,
    );
  }

  store.sessionActive = true;
  store.lastSessionId = sessionId;
  appendEntry('INFO', 'BOOT', '游戏启动', {
    ua: typeof navigator !== 'undefined' ? navigator.userAgent : 'headless',
    dpr: typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1,
    screen: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '0x0',
    heap: sampleJsHeapMB(),
  });

  function setTelemetryProvider(fn) {
    telemetryProvider = typeof fn === 'function' ? fn : null;
  }

  function recordHeartbeat(overrideSnap = null) {
    const snap = overrideSnap || (telemetryProvider ? telemetryProvider() : null) || {};
    store.lastHeartbeat = {
      t: nowIso(),
      sid: sessionId,
      ...snap,
      heap: sampleJsHeapMB(),
    };
    writeStore(store);
    return store.lastHeartbeat;
  }

  function logInfo(tag, message, extra = null) {
    return appendEntry('INFO', tag, message, extra);
  }

  function logWarn(tag, message, extra = null) {
    return appendEntry('WARN', tag, message, extra);
  }

  function logError(tag, err, extra = null) {
    const info = safeFormatError(err);
    const key = `${tag}:${info.message}`;
    const now = Date.now();
    if (key === lastThrottleKey && now - lastThrottleTime < ERROR_THROTTLE_MS) {
      return null;
    }
    lastThrottleKey = key;
    lastThrottleTime = now;
    const snap = telemetryProvider ? telemetryProvider() : null;
    return appendEntry('ERROR', tag, info.message, {
      stack: info.stack,
      ...(extra || {}),
      snap,
      heap: sampleJsHeapMB(),
    });
  }

  function markCleanShutdown() {
    if (!store.sessionActive) return;
    store.sessionActive = false;
    recordHeartbeat();
    writeStore(store);
  }

  function installGlobalHandlers(onCleanExit = null, { shouldConfirmClose = null } = {}) {
    if (typeof window === 'undefined') return;
    window.addEventListener('error', (ev) => {
      const errObj = ev.error || new Error(`${ev.message || 'Script error'} @ ${ev.filename || ''}:${ev.lineno || 0}:${ev.colno || 0}`);
      logError('WINDOW_ERROR', errObj, {
        filename: ev.filename || '',
        lineno: ev.lineno || 0,
        colno: ev.colno || 0,
      });
    });
    window.addEventListener('unhandledrejection', (ev) => {
      logError('UNHANDLED_REJECTION', ev.reason || 'Unhandled Promise rejection');
    });
    // 防误关标签页拦截（仅弹窗确认，绝不在 beforeunload 提前销毁离屏 Canvas，防止点“取消”后画面变黑！）
    window.addEventListener('beforeunload', (ev) => {
      let needConfirm = false;
      try {
        needConfirm = typeof shouldConfirmClose === 'function' ? Boolean(shouldConfirmClose()) : false;
      } catch (_) {
        needConfirm = false;
      }
      if (needConfirm) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    });
    // 仅在页面真正卸载 (pagehide) 时记录正常关闭日志并归零释放 GPU 显存表面
    window.addEventListener('pagehide', () => {
      try {
        appendEntry('INFO', 'TAB_CLOSE', '标签页正常关闭或刷新', telemetryProvider ? telemetryProvider() : null);
      } catch (_) {
        // ignore
      }
      try {
        onCleanExit?.();
      } catch (_) {
        // ignore cleanup error on pagehide
      }
      markCleanShutdown();
    });
  }

  function getSummary() {
    let errorCount = 0;
    let warnCount = 0;
    for (let i = 0; i < store.entries.length; i++) {
      const lv = store.entries[i].level;
      if (lv === 'ERROR') errorCount += 1;
      else if (lv === 'WARN') warnCount += 1;
    }
    return {
      sessionId,
      totalEntries: store.entries.length,
      errorCount,
      warnCount,
      detectedPreviousHardCrash,
      previousCrashSnapshot,
      lastHeartbeat: store.lastHeartbeat,
      liveTelemetry: telemetryProvider ? telemetryProvider() : null,
      liveHeap: sampleJsHeapMB(),
    };
  }

  function formatReportText() {
    const sum = getSummary();
    const lines = [
      '========================================================================',
      '《赤沙悬墨》本地运行与崩溃诊断日志',
      `导出时间: ${nowIso()}`,
      `当前会话: ${sum.sessionId}`,
      `浏览器: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'headless'}`,
      `窗口/DPR: ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight} @ DPR ${window.devicePixelRatio || 1}` : 'N/A'}`,
      `日志统计: 共 ${sum.totalEntries} 条（ERROR ${sum.errorCount} / WARN ${sum.warnCount}）`,
      `上次异常闪退检测: ${sum.detectedPreviousHardCrash ? '是（检测到未正常退出会话）' : '否'}`,
      `实时遥测: ${JSON.stringify(sum.liveTelemetry || {})}`,
      `实时 JS 堆内存: ${JSON.stringify(sum.liveHeap || '浏览器未暴露 performance.memory')}`,
      `最近心跳快照: ${JSON.stringify(sum.lastHeartbeat || null)}`,
      '========================================================================',
      '',
    ];
    for (let i = 0; i < store.entries.length; i++) {
      const e = store.entries[i];
      lines.push(`[${e.t}] [${e.sid}] [${e.level}] [${e.tag}] ${e.msg}`);
      if (e.extra) {
        try {
          const { stack, ...rest } = e.extra;
          if (Object.keys(rest).length) {
            lines.push(`    meta: ${JSON.stringify(rest)}`);
          }
          if (stack) {
            lines.push(`    stack: ${String(stack).replace(/\n/g, ' | ')}`);
          }
        } catch (_) {
          // ignore
        }
      }
    }
    return lines.join('\n');
  }

  function exportLogs() {
    const text = formatReportText();
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return { ok: false, text };
    }
    try {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const filename = `chisha-xuanmo-log-${stamp}.log`;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        } catch (_) {
          // ignore
        }
      }, 250);
      return { ok: true, filename, bytes: text.length };
    } catch (err) {
      return { ok: false, error: err, text };
    }
  }

  async function copyLogsToClipboard() {
    const text = formatReportText();
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return { ok: true, chars: text.length };
      }
    } catch (_) {
      // fallback below
    }
    return { ok: false, text };
  }

  function clearLogs() {
    store.entries = [];
    detectedPreviousHardCrash = false;
    previousCrashSnapshot = null;
    appendEntry('INFO', 'LOG_CLEARED', '用户手动清空了历史日志');
  }

  const api = {
    sessionId,
    setTelemetryProvider,
    installGlobalHandlers,
    recordHeartbeat,
    logInfo,
    logWarn,
    logError,
    markCleanShutdown,
    getSummary,
    formatReportText,
    exportLogs,
    copyLogsToClipboard,
    clearLogs,
  };

  if (typeof window !== 'undefined') {
    window.__inkCrashLog = api;
  }
  return api;
}
