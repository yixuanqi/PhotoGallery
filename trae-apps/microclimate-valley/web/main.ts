import { mountApp, type MountedApp } from '@byted-trae/trae-app-kit/web';
import {
  stateSchema, liveSchema, userSchema, saveSchema, syncSchema, saveResultSchema,
  type Bookmark, type LiveState,
} from '../shared/schema.js';
import { mountScene, type Snapshot } from './scene.js';
import { areas, seasons, button, status, showDetails, showBookmark, renderCurrent, reserveBanner } from './view.js';

const disconnectBanner = reserveBanner();
mountScene();
const api = window.WeatherValleyAPI;
const director = window.WeatherValley.director;
const life = new AbortController();
const { signal } = life;
const saveButton = button('btnTraeBookmark');
const loginButton = button('cloudLogin');
document.body.classList.add('trae-host-active');
let client: MountedApp;
let owner = '';
let guest = false;
let initialized = false;
let revision = -1;
let applied = 0;
let bookmark:Bookmark|null = null;
let pending:ReturnType<typeof saveSchema.parse>|null = null;
let saving = false;
let failures = 0;
let polling = false;
let again = false;
let pollTimer = 0;
let syncTimer = 0;
let dirty = '';
let lastReport = '';
let lastWonders = '';
let lastAck = 0;
let noticeUntil = 0;
let holding = false;
let ready = false;

const statusCode = (error:unknown) => (error as {status?:number}|null)?.status;
const bound = (n:number, lo=0, hi=1) => Math.min(hi,Math.max(lo,n));
function scene(s:Snapshot) {
  return {
    season:s.season, is_night:s.isNight, camera:{to:s.zone, ...s.camera},
    weather:{wind:bound(s.wind/220,-1,1), rain:bound(s.rain), fog:bound(s.fog),
      temperature:bound(s.temperature,0.12,0.95)},
  };
}

function updateControls() {
  if (signal.aborted) return;
  loginButton.hidden = !guest || client.mode !== 'web';
  saveButton.disabled = saving || (!initialized && !guest && !failures);
  saveButton.textContent = saving ? '收藏中…' : guest && client.mode === 'web' ? '一键登录' :
    pending ? '重试收藏' : initialized ? '收藏此景' : '重新连接';
}
function notice(message:string, duration=5000, error=false) {
  noticeUntil = Date.now() + duration;
  status(message,error);
}
function showOnline() {
  if (Date.now() < noticeUntil || saving || pending) return;
  status(bookmark ? '云书签 · ' + bookmark.title + ' #' + bookmark.id.slice(0,8) :
    '已连接 · 点「拖镜头」可单指取景');
}
function clearIdentity() {
  owner = '';
  initialized = false;
  pending = bookmark = null;
  showBookmark(null);
  // Do not copy the old scene, stamps or pending save into a different account.
  document.getElementById('app')!.hidden = true;
  client.dispose();
  location.reload();
}
function disconnected(error:unknown) {
  if (signal.aborted) return;
  if (statusCode(error) === 401 || statusCode(error) === 403) {
    if (owner) return clearIdentity();
    guest = true;
    status('访客体验 · 登录后可收藏');
  } else {
    failures++;
    notice(pending ? '未获确认 · 可重试同一书签' : '连接中断 · 正在重连',3000,true);
  }
  updateControls();
}

async function post(path:string, tool:string, data:Record<string,unknown>) {
  if (signal.aborted) throw new Error('Closed');
  if (client.mode === 'host') {
    const result = await client.callTool({name:tool,arguments:data},{timeout:15000,signal});
    if (result.isError) throw new Error('Tool rejected');
    return result.structuredContent;
  }
  const headers = new Headers({'Content-Type':'application/json'});
  const ppe = document.querySelector<HTMLMetaElement>('meta[name="trae-app-ppe"]')?.content;
  if (ppe) {
    headers.set('x-tt-env',decodeURIComponent(ppe));
    headers.set('x-use-ppe','1');
  }
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  const timer = window.setTimeout(stop,15000);
  signal.addEventListener('abort',stop,{once:true});
  try {
    const response = await fetch(path,{method:'POST',headers,credentials:'same-origin',
      redirect:'error',body:JSON.stringify(data),signal:cancel.signal});
    if (!response.ok) throw Object.assign(new Error('Request failed'),{status:response.status});
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort',stop);
  }
}

function restore(b:Bookmark, manual:boolean) {
  api.restoreBookmark(b);
  const s = api.getSnapshot();
  const adjusted = s.camera.x !== b.camera.x || s.camera.y !== b.camera.y ||
    Math.abs(s.camera.zoom - b.camera.zoom) > .005;
  renderCurrent(s);
  notice((adjusted ? '已按屏幕适配' : '已恢复') + ' · ' + b.title + ' #' + b.id.slice(0,8),7000);
  if (manual) showDetails(true,true);
  queueSync('bookmark_restored',300);
}

function saved(b:Bookmark) {
  pending = null;
  bookmark = b;
  showBookmark(b);
  showDetails(true,true);
  notice('已收藏 · ' + b.title + ' #' + b.id.slice(0,8),8000);
  updateControls();
}

function accept(live:LiveState) {
  if (signal.aborted) return;
  if (live.uid !== owner) return clearIdentity();
  if (live.revision < revision) return;
  revision = live.revision;
  const first = !initialized;
  initialized = true;
  guest = false;
  failures = 0;
  applied = Math.max(applied,live.applied_seq);
  const unlocked = live.unlocked_wonders.join('|');
  if (unlocked !== lastWonders) api.importUnlockedWonders(live.unlocked_wonders);
  lastWonders = unlocked;
  bookmark = live.latest_bookmark;
  showBookmark(bookmark);
  if (bookmark && pending?.event_id === bookmark.id) saved(bookmark);
  if (first && bookmark) restore(bookmark,false);
  updateControls();
  if (live.seq > applied) {
    // Never mark a packet consumed before the real scene has accepted it.
    if (!live.commands.length && !live.narration) return;
    if (!director.applyDirectorPayload(live)) {
      notice('指令未执行 · 请检查天象与机位',4500,true);
      return;
    }
    applied = live.seq;
    showDetails(false);
    notice('已执行 · 第 ' + applied + ' 组指令',3500);
    renderCurrent(api.getSnapshot());
    queueSync('director_applied',live.commands.some(c => c.op === 'camera_move') ? 1250 : 350);
  } else if (first && !bookmark && !document.body.classList.contains('intro-active')) {
    queueSync('entered');
  }
  if (live.applied_seq < applied && !syncTimer && !dirty) queueSync('receipt_retry');
  showOnline();
}

function schedule(delay=2600) {
  if (!ready || document.hidden || signal.aborted) return;
  clearTimeout(pollTimer);
  pollTimer = window.setTimeout(() => void poll(),delay);
}
function refresh() {
  if (polling) again = true;
  else schedule(70);
}
function queueSync(reason:string, delay=950) {
  if (!initialized || signal.aborted) return;
  clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    syncTimer = 0;
    dirty = reason;
    refresh();
  },delay);
}
function reportKey(s:Snapshot) {
  return JSON.stringify([s.season,s.isNight,s.camera,s.unlockedIds,applied]);
}
async function poll() {
  if (signal.aborted || polling || document.hidden) return;
  polling = true;
  try {
    if (!owner) {
      const account = userSchema.parse(await client.read({path:'/api/me',tool:'current_user'}));
      if (signal.aborted) return;
      owner = account.uid;
    }
    // One read or receipt per cycle. since_seq excludes applied, not-yet-acknowledged batches.
    if (initialized && dirty && !holding && !document.body.classList.contains('intro-active')) {
      const s = api.getSnapshot();
      const reason = dirty;
      const key = reportKey(s);
      dirty = '';
      const report = syncSchema.parse({...scene(s), zone:s.zone, applied_seq:applied,
        unlocked_wonders:s.unlockedIds, prosperity:s.prosperity, village_tier:s.villageTier,
        expected_uid:owner, reason});
      try {
        const result = await post('/api/sync','sync_client_state',report);
        if (signal.aborted) return;
        lastReport = key;
        lastAck = Date.now();
        accept(liveSchema.parse(result));
      } catch (error) {
        dirty ||= reason;
        throw error;
      }
    } else {
      const raw = await client.read({path:'/api/live?since_seq=' + applied,
        tool:'get_live_state',arguments:{since_seq:applied}});
      if (!signal.aborted) accept(liveSchema.parse(raw));
    }
  } catch (error) {
    disconnected(error);
    if (initialized && failures) {
      // Recheck account via a read before retrying a failed receipt.
      dirty = '';
      if (applied) queueSync('retry',Math.min(35000,4500 * (2 ** Math.min(failures,3))));
    }
  } finally {
    polling = false;
    const delay = guest ? 30000 : failures ? Math.min(30000,1500 * 2 ** Math.min(5,failures)) : again ? 80 : 2600;
    again = false;
    schedule(delay);
  }
}

function login() {
  if (client.mode === 'web') {
    location.assign('/__trae_app_oauth/login?return_to=' + encodeURIComponent(location.pathname + location.search));
  } else {
    notice('请在 TRAE 登录并授权后重试',5000,true);
    refresh();
  }
}

function eventId():string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Some sandboxed frames expose getRandomValues but omit the secure-context convenience API.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes,b => b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

async function save() {
  if (saving || signal.aborted) return;
  if (guest) return login();
  if (!initialized || !owner) return refresh();
  let submitted = false;
  saving = true;
  updateControls();
  try {
    if (!pending) {
      const s = api.getSnapshot();
      pending = saveSchema.parse({
        ...scene(s), expected_uid:owner, event_id:eventId(),
        title:seasons[s.season] + (s.isNight ? '夜' : '日') + ' · ' + areas[s.zone],
        note:'手动取景，已解锁 ' + s.unlockedCount + '/' + s.totalWonders + ' 枚奇观',
      });
    }
    const request = pending;
    submitted = true;
    status('正在收藏此刻的天气和机位…');
    const response = saveResultSchema.parse(await post('/api/bookmarks','save_climate_bookmark',request));
    if (signal.aborted || pending !== request) return;
    if (response.bookmark.id !== request.event_id) throw new Error('Mismatched save receipt');
    revision = Math.max(revision,response.revision);
    saved(response.bookmark);
    queueSync('bookmark_saved',250);
  } catch (error) {
    if (signal.aborted) return;
    if (!submitted) {
      notice('场景读取失败 · 请稍后重新收藏',8000,true);
      return;
    }
    if (!pending) return; // The subsequent live read already confirmed this event.
    if (statusCode(error) === 401 || statusCode(error) === 403) return clearIdentity();
    if ([400,409,422].includes(statusCode(error) ?? 0)) {
      pending = null;
      notice('收藏未成功 · 请检查账号或书签余量',8500,true);
    } else {
      notice('未获确认 · 可重试同一书签',8000,true);
    }
    refresh();
  } finally {
    saving = false;
    updateControls();
  }
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    api.showNarration('当前窗口不支持全屏，可在 TRAE 中展开工具面板。');
  }
}

window.WeatherValley.traeBridge = {
  quickSaveCurrentBookmark() { void save(); },
  toggleExpandMode() { void fullscreen(); },
};
api.onWonderUnlocked = () => queueSync('wonder_unlocked',900);
loginButton.addEventListener('click',login,{signal});
button('restoreScene').addEventListener('click',() => {
  if (bookmark && initialized) restore(bookmark,true);
},{signal});
button('toggleScene').addEventListener('click',() => showDetails(!!button('savedScene').hidden),{signal});
button('closeScene').addEventListener('click',() => showDetails(false),{signal});
button('btnHandMode').addEventListener('click',() => {
  notice(button('btnHandMode').classList.contains('active') ?
    '拖动画面取景 · 滚轮或双指缩放' : '拖云、划风或轻触太阳调天气');
},{signal});

const canvas = document.getElementById('valleyCanvas')!;
canvas.addEventListener('pointerdown',() => {
  holding = true;
  showDetails(false);
},{signal,passive:true});
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,() => {
    if (!holding) return;
    holding = false;
    queueSync('gesture',1300);
  },{signal,passive:true});
}
canvas.addEventListener('wheel',() => queueSync('zoom',950),{signal,passive:true});
window.addEventListener('keyup',() => queueSync('keyboard'),{signal});
document.getElementById('app')!.addEventListener('click',event => {
  if ((event.target as Element).closest('#hudTopRight,.hud-season-pill,.start-menu-list')) queueSync('control',1400);
},{signal});
document.addEventListener('visibilitychange',() => {
  if (document.hidden) {
    holding = false;
    clearTimeout(pollTimer);
  } else refresh();
},{signal});
window.addEventListener('online',refresh,{signal});
window.addEventListener('pageshow',refresh,{signal});
const tick = window.setInterval(() => {
  if (document.hidden || document.body.classList.contains('intro-active')) return;
  const s = api.getSnapshot();
  renderCurrent(s);
  if (!initialized || guest || failures) return;
  showOnline();
  // A drifting breeze alone should never cause a continuous database write loop.
  if (Date.now() - lastAck > 16000 && !holding && !dirty && !syncTimer &&
      reportKey(s) !== lastReport) queueSync('scene_changed',1000);
},450);

function dispose() {
  if (signal.aborted) return;
  life.abort();
  clearInterval(tick);
  clearTimeout(pollTimer);
  clearTimeout(syncTimer);
  showDetails(false);
  disconnectBanner();
  api.onWonderUnlocked = null;
  api.dispose();
}
client = mountApp({
  name:'microclimate-valley', version:'1.9.8', state:stateSchema,
  // The Kit can push several result shapes. Always get a fresh, account-scoped live packet.
  render:refresh, onResult:refresh, onDispose:dispose,
  onError(error) { if (ready) disconnected(error); },
});
void client.ready.catch(error => {
  disconnected(error);
}).finally(() => {
  ready = true;
  if (!signal.aborted) void poll();
});
