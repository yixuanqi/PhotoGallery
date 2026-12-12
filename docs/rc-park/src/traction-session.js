import { TRACTION_ROUTES } from './traction-routes.js';
import { SKILLS } from './skill-layout.js';
import { COURSE } from './course.js';
import { createTractionReview } from './traction-review.js';
import { observePhysicsSubsteps } from './wheel-ground.js';

const layouts = {
  ...TRACTION_ROUTES,
  lane: { ...COURSE.spawn, map:'park', label:'制动通道', entrySpeedMps:2 },
  circle: { ...SKILLS.circle.spawn, map:'park', label:'定圆' },
  eight: { ...SKILLS.eight.spawn, map:'park', label:'八字' }
};
const tips = {
  sand:'沿坡直行 6 米。先按 W，再按 R 重来，试试 Shift + W 起步后松开 Shift。',
  brake:'直行加速到 2 m/s，松开 W 并按住空格刹停。',
  turn:'直行到 2 m/s，按 A 或 D 转弯，同时按空格制动。',
  lane:'沿白线直行。比较相近车速下的滑行和空格急刹。',
  circle:'沿圆环行驶，试着在弯中轻收油，再加速。',
  eight:'沿八字交替转向，比较内外轮的横滑。',
  free:'自由驾驶，随时按 H 选择试验路段。'
};

// An experiment is a separate document lifetime. Entering a scored course
// reloads the normal vehicle and the original profile before the first tick.
export function isTractionSession(query) {
  return query.get('traction')==='1' && query.get('mode')!=='training' &&
    !query.has('course') && !query.has('skill') && query.get('art')!=='kenney';
}

export function createTractionSession({ query, stage, system, vehicle, reviewEvents, canRecord, launch }) {
  const review = createTractionReview(reviewEvents);
  const get = id => document.getElementById(id);
  let trial = Object.hasOwn(layouts,query.get('trial')) ? query.get('trial') : 'free';
  let unsubscribe;
  stage.dataset.traction='true';
  get('traction-trials').hidden=false;
  get('review-run').textContent='P 轮胎复盘';
  get('review-run').setAttribute('aria-keyshortcuts','P');
  get('go-training').textContent='退出试驾并进入训练';
  get('garage-exit').textContent='返回试驾起点';
  const options = get('traction-options');
  for (const [id,route] of Object.entries(layouts)) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.trial=id;
    button.textContent=route.label;
    button.addEventListener('click',()=>{ choose(id); launch(route.map ?? 'songxi'); });
    options.append(button);
  }
  function choose(id) {
    trial=id;
    const url=new URL(location.href);
    url.searchParams.delete('start');
    url.searchParams.delete('map');
    if (id==='free') url.searchParams.delete('trial');
    else url.searchParams.set('trial',id);
    history.replaceState(null,'',url);
    updateLinks();
  }
  function updateLinks() {
    const reverse = new URL(location.href);
    if (query.get('reverse')==='experiment') reverse.searchParams.delete('reverse');
    else reverse.searchParams.set('reverse','experiment');
    get('reverse-mode').href=reverse.href;
    for (const button of options.children)
      button.setAttribute('aria-pressed', String(button.dataset.trial===trial));
    get('traction-tip').textContent=tips[trial]+' 试驾不存档。R 复位，P 看曲线。';
  }
  function setRecording(enabled) {
    unsubscribe?.();
    unsubscribe=null;
    if (enabled) unsubscribe=observePhysicsSubsteps(system,sample=>{
      if (canRecord()) review.record(sample,vehicle.getAppliedControl());
    });
  }
  updateLinks();
  setRecording(true);
  return {
    review, setRecording,
    get trial(){ return trial; },
    get route(){ return layouts[trial]; },
    get label(){ return layouts[trial]?.label ?? '自由驾驶'; },
    free(){ choose('free'); },
    reset(setup,spawn) {
      review.reset({ trial, label:this.label, ...this.route, ...spawn, tires:setup.tires, setup:{...setup},
        reverseMode:query.get('reverse')==='experiment' ? 'experiment' : 'classic' });
    }
  };
}
