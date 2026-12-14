import { mountApp, type MountedApp } from '@byted-trae/trae-app-kit/web';
import { stateSchema, userSchema } from '../shared/schema.js';
import { latestTastingSchema, tastingInputSchema } from '../shared/tasting.js';
import { mountScene } from './scene-v46.js';
import { TastingSync, type Phase, type SaveRequest, type View } from './sync.js';

const get = (id: string) => document.getElementById(id)!;
const journal = get('journal');
const toggle = get('journal-toggle');
const card = get('journal-card');
const action = get('journal-action') as HTMLButtonElement;
const scores = get('journal-scores');
const life = new AbortController();
const signal = life.signal;
const teaNames = { longjing: '明前龙井', keemun: '祁门红茶', jasmine: '茉莉银针' };
const preview = location.protocol === 'file:';
let mounted: MountedApp | undefined;
let phase: Phase = 'connecting';
let currentEvent: string | undefined;
let currentOwner: string | undefined;
const noteSync = document.createElement('p');
noteSync.id = 'note-sync';
noteSync.className = 'note-sub';
noteSync.role = 'status';
get('note-context').after(noteSync);

const status: Record<Phase, [string, string]> = {
  connecting: ['正在连接', '正在读取当前账号的品茗记录。'],
  connected: ['品茗记录', '出汤后放下冲泡杯，即可同步最近一泡。'],
  saving: ['正在同步', '等待保存确认后再请 Agent 复盘。'],
  saved: ['已同步', '可以在 TRAE 对话里问「下一泡只改一个变量，怎么调？」'],
  retry: ['未同步 · 重试', '本次出汤尚未确认。请在关闭页面前重试，待同步的记录只保留在本页。'],
  login: ['登录后可同步', '请先完成 TRAE 授权。登录前泡的茶只在本页展示。'],
  offline: ['连接中断', '可继续练习。请刷新连接，确认账号后再出汤。'],
  conflict: ['记录已更新', '另一端已更新记录，本次未覆盖。请核对最近一泡，再继续冲泡。'],
  unbound: ['本泡未同步', '出汤时尚未确认账号。请重新连接后再泡一杯。'],
  invalid: ['记录无效', '本泡缺少有效参数，请清杯重沏。'],
};

function expand(open: boolean) {
  card.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
}

function draw({phase: next, last}: View) {
  if (signal.aborted) return;
  phase = next;
  const canView = !['login', 'offline', 'connecting', 'unbound'].includes(next);
  const t = canView ? last : null;
  const [label, hint] = status[next];
  const warning = !['connecting', 'connected', 'saved', 'saving'].includes(next);
  journal.toggleAttribute('data-warning', warning);
  get('journal-status').textContent = next === 'connected' && t ? '最近一泡' : label;
  get('journal-title').textContent = t ? '最近同步 · ' + teaNames[t.teaId] + ' 第 ' + t.steepIndex + ' 泡' :
    next === 'connected' ? '还没有冲泡记录' : label;
  get('journal-meta').textContent = t
    ? [t.grams.toFixed(1) + ' g', t.totalMl + ' ml', t.initTemp.toFixed(1) + ' ℃', t.steepSec + ' 秒'].join(' · ')
    : '';
  scores.hidden = !t;
  scores.replaceChildren(...(t?.flavors.map(({label, val}) => {
    const item = document.createElement('span');
    item.textContent = label + ' ' + val;
    return item;
  }) ?? []));
  get('journal-hint').textContent = t && !warning && next === 'connected'
    ? '风味分值为教学模拟。可在 TRAE 对话里询问这一泡的调整建议。' : hint;
  action.disabled = next === 'saving';
  action.textContent = next === 'login' && mounted?.mode === 'web' ? 'TRAE 登录' :
    warning ? '重新连接' : '刷新记录';
  if (next === 'retry') action.textContent = '重试同步';
  noteSync.textContent = !currentEvent ? '' :
    t?.eventId === currentEvent && !warning ? '最近一次出汤已同步，可在 TRAE 对话中复盘。' :
    warning ? hint : next === 'saving' ? '正在同步最近一次出汤…' : '云端记录已变化，点左下角核对最近一泡。';
  journal.hidden = false;
}

function clearPersonalView() {
  currentEvent = undefined;
  currentOwner = undefined;
  expand(false);
  // A prior account's local tasting note must not remain open after re-login.
  get('note-overlay').classList.remove('open');
  scene.dispose();
  scene = mountScene(onTasting);
}

async function write(request: SaveRequest) {
  if (!mounted) throw new Error('未连接');
  let value: unknown;
  if (mounted.mode === 'host') {
    const result = await mounted.callTool({ name: 'save_tasting', arguments: request }, {timeout: 15000});
    if (result.isError) throw new Error('保存未获确认');
    value = result.structuredContent;
  } else {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    const ppe = document.querySelector<HTMLMetaElement>('meta[name="trae-app-ppe"]')?.content;
    if (ppe) {
      headers.set('x-tt-env', decodeURIComponent(ppe));
      headers.set('x-use-ppe', '1');
    }
    const result = await fetch('/api/tastings', {
      method: 'POST', headers, credentials: 'same-origin', redirect: 'error',
      body: JSON.stringify(request), signal: AbortSignal.timeout(15000),
    });
    if (!result.ok) throw Object.assign(new Error('未能保存'), {status: result.status});
    value = await result.json();
  }
  return stateSchema.parse(value);
}

const sync = new TastingSync({
  read: async () => {
    if (!mounted) throw new Error('未连接');
    return latestTastingSchema.parse(await mounted.read({
      path: '/api/tastings/latest', tool: 'get_latest_tasting',
    }));
  },
  write,
}, draw, clearPersonalView);

function onTasting(input: Parameters<typeof tastingInputSchema.parse>[0]) {
  if (preview || signal.aborted) return;
  const checked = tastingInputSchema.safeParse(input);
  if (!checked.success) {
    draw({phase:'invalid', last:null});
    return;
  }
  currentEvent = checked.data.eventId;
  void sync.record(checked.data);
}

function dispose() {
  if (signal.aborted) return;
  life.abort();
  scene.dispose();
  sync.dispose();
}

// The public site inserts a variable-height TRAE header as a body child.
// Keep both the desktop host and the standalone file at their original origin.
function reserveHostingHeader() {
  let banner: Element | null = null;
  const root = document.documentElement;
  const resize = () => {
    const r = banner?.getBoundingClientRect();
    const offset = r && r.top <= 1 && r.bottom > 0 ? Math.ceil(r.bottom) : 0;
    if (offset) root.style.setProperty('--host-top', offset + 'px');
    else root.style.removeProperty('--host-top');
  };
  const size = new ResizeObserver(resize);
  const attach = () => {
    const next = document.querySelector('body > trae-app-banner');
    if (next === banner) return;
    size.disconnect();
    banner = next;
    if (banner) size.observe(banner);
    resize();
  };
  const insertion = new MutationObserver(attach);
  insertion.observe(document.body, {childList:true});
  signal.addEventListener('abort', () => {
    insertion.disconnect();
    size.disconnect();
    root.style.removeProperty('--host-top');
  }, {once:true});
  attach();
}
if (!preview) reserveHostingHeader();
let scene = mountScene(onTasting);

if (preview) {
  get('journal-status').textContent = '离线体验';
  get('journal-title').textContent = '本页仅供离线练习';
  get('journal-hint').textContent = '登录 TRAE 版后可同步品茗记录，并在对话中复盘。';
  action.hidden = true;
  journal.hidden = false;
  window.addEventListener('pagehide', event => { if (!event.persisted) dispose(); }, {signal});
} else {
  draw({phase:'connecting', last:null});
  mounted = mountApp({
    name: 'tea-simulator',
    version: '0.4.6',
    state: stateSchema,
    render(state) {
      sync.accept(state);
    },
    // Tool-panel results may be legacy runs or tasting snapshots. Never feed
    // an arbitrary result into the active brew or reinitialize the scene.
    onResult() { void sync.refresh(); },
    onDispose: dispose,
    onError: e => sync.disconnected(e),
  });
  const client = mounted;
  void client.ready.then(async () => {
    const account = userSchema.parse(await client.read({path: '/api/me', tool:'current_user'}));
    if (!signal.aborted) currentOwner = account.uid;
  }).catch(error => sync.disconnected(error));

  const refresh = () => { if (!document.hidden) void sync.refresh(); };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) expand(false);
    else refresh();
  }, {signal});
  window.addEventListener('online', refresh, {signal});
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); }, {signal});
  action.addEventListener('click', async () => {
    if (phase === 'login' && client.mode === 'web') {
      location.assign('/__trae_app_oauth/login?return_to=' + encodeURIComponent(location.pathname + location.search));
      return;
    }
    try {
      const {uid} = userSchema.parse(await client.read({path:'/api/me',tool:'current_user'}));
      if (signal.aborted) return;
      if (currentOwner && currentOwner !== uid) {
        sync.disconnected({status:401});
        expand(false);
      }
      currentOwner = uid;
      await sync.refresh();
    } catch (error) { sync.disconnected(error); }
  }, {signal});
}
toggle.addEventListener('click', () => expand(!!card.hidden), {signal});
get('journal-close').addEventListener('click', () => expand(false), {signal});
document.addEventListener('pointerdown', event => {
  if (event.target instanceof Node && !journal.contains(event.target)) expand(false);
}, {signal});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') expand(false);
}, {signal});
