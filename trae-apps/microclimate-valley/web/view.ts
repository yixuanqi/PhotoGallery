import type { Bookmark } from '../shared/schema.js';
import type { Snapshot } from './scene.js';

export const seasons = { spring:'春', summer:'夏', 'late-autumn':'秋', winter:'冬' };
export const areas = { bay:'海湾', village:'村落', forest:'密林', alpine:'雪峰' };
export const button = (id:string) => document.getElementById(id) as HTMLButtonElement;
const text = (id:string, value:string) => {
  const element = document.getElementById(id)!;
  if (element.textContent !== value) element.textContent = value;
};
const coords = ({x,y,zoom}:Snapshot['camera']) => 'x ' + x + '  y ' + y + '  ×' + zoom.toFixed(2);

export function status(message:string, error=false) {
  button('cloudDock').toggleAttribute('data-error',error);
  text('cloudState',message);
  button('cloudState').title = message;
}

export function renderCurrent(s:Snapshot) {
  const line = seasons[s.season] + (s.isNight ? '夜' : '日') + ' · ' + areas[s.zone] + '  ' + coords(s.camera);
  text('liveCamera',line);
  button('liveCamera').title = '当前机位  ' + line;
}

let collapse = 0;
export function showDetails(open:boolean, temporary=false) {
  clearTimeout(collapse);
  button('savedScene').hidden = !open;
  button('toggleScene').setAttribute('aria-expanded', String(open));
  document.getElementById('app')!.classList.toggle('details-open', open);
  if (open && temporary) collapse = window.setTimeout(() => showDetails(false), 8000);
}

export function showBookmark(b:Bookmark|null) {
  button('toggleScene').hidden = button('restoreScene').hidden = !b;
  if (!b) {
    showDetails(false);
    for (const id of ['savedTitle','savedCamera','savedWeather']) text(id,'');
    button('savedTitle').title = '';
    return;
  }
  const w = b.weather;
  text('savedTitle','云端 · ' + b.title + '  #' + b.id.slice(0,8));
  button('savedTitle').title = b.id;
  text('savedCamera', seasons[b.season] + (b.is_night ? '夜' : '日') + '  ' + coords(b.camera));
  text('savedWeather', '风 ' + w.wind.toFixed(3) + '  雨 ' + w.rain.toFixed(2) +
    '  雾 ' + w.fog.toFixed(2) + '  温度 ' + w.temperature.toFixed(2));
}

// Observe a real deployed banner even when it is inserted after the page has mounted.
export function reserveBanner() {
  let banner:Element|null = null;
  function measure() {
    const root = document.documentElement;
    const size = Math.max(0, Math.ceil(banner?.getBoundingClientRect().bottom ?? 0)) + 'px';
    if (root.style.getPropertyValue('--host-bar') !== size) {
      root.style.setProperty('--host-bar',size);
      window.dispatchEvent(new Event('resize'));
    }
  }
  const resize = new ResizeObserver(measure);
  function scan() {
    const next = document.querySelector('body > trae-app-banner');
    if (next === banner) return;
    resize.disconnect();
    banner = next;
    if (banner) resize.observe(banner);
    measure();
  }
  const mutations = new MutationObserver(scan);
  mutations.observe(document.body, {childList:true});
  scan();
  return () => { mutations.disconnect(); resize.disconnect(); };
}
