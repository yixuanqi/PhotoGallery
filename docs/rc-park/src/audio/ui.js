import { readMix, settingsKey, readOverride, fromPercent, toPercent } from './config.js';
import { createAudioRuntime } from './runtime.js';

export function audioLink(href,query) {
  const audio = query.get('audio');
  if (audio !== '0' && audio !== '1') return href;
  const url = new URL(href,location.href);
  url.searchParams.set('audio',audio);
  return url.href;
}

export function attachAudio({ app, vehicle, query, model, storage, diagnostics, legacy }) {
  const id = name => document.getElementById('audio-'+name);
  const panel = id('settings'), mute = id('mute');
  const status = id('state');
  const abort = new AbortController();
  function listen(target, type, handler, capture = false) {
    target.addEventListener(type,handler,{signal:abort.signal,capture});
  }
  let saved;
  const override = legacy ? 'off' : readOverride(query);
  if (model === 'A' && override !== 'off') {
    try { saved = JSON.parse(storage?.getItem(settingsKey) ?? 'null'); } catch { /* Optional. */ }
  }
  function show(state,mix) {
    const inactive = state === 'bypassed' || state === 'unsupported';
    const audible = channel => !channel.muted && toPercent(channel) > 0;
    const quiet = !audible(mix.master) || !(audible(mix.buses.mechanical) || audible(mix.buses.ground));
    status.textContent = state === 'bypassed' ? '已旁路' : state === 'unsupported' ? '设备不可用'
      : quiet ? '已静音' : state === 'locked' ? '按键或点击启用' : state === 'paused' ? '暂停' : '已开启';
    mute.checked = mix.master.muted;
    id('controls').disabled = inactive;
    for (const [name,channel] of [['master',mix.master],['mechanical',mix.buses.mechanical],['ground',mix.buses.ground]]) {
      const percent = toPercent(channel);
      id(name).value = String(percent);
      id(name+'-value').textContent = percent+'%';
    }
  }
  const runtime = createAudioRuntime({
    model, diagnostics, audioOverride:override, mix:readMix(saved),
    borrowContext:() => app.soundManager?.context ?? null,
    onState:show
  });
  function change(patch, persist) {
    const mix = runtime.getMix();
    runtime.setMix({...mix,...patch});
    if (persist && model === 'A') {
      try { storage?.setItem(settingsKey,JSON.stringify(runtime.getMix())); } catch { /* Memory only. */ }
    }
  }
  function setMuted(muted, persist = false) {
    change({master:{...runtime.getMix().master,muted}},persist);
  }
  function dispose() {
    abort.abort();
    if (!runtime.bypassed) vehicle.setAudioSink(null);
    runtime.dispose();
  }
  show(runtime.state(),runtime.getMix());
  if (!runtime.bypassed) {
    vehicle.setAudioSink({ currentEpoch:runtime.currentEpoch, captureStep:runtime.captureStep });
    const wake = e => {
      if (e.isTrusted && !e.repeat && !document.hidden && !['running','unsupported'].includes(runtime.state())) {
        void runtime.unlockFromGesture();
      }
    };
    listen(window,'pointerdown',wake,true);
    listen(window,'keydown',wake,true);
    listen(window,'pointerup',wake,true);
    listen(window,'blur',()=>runtime.setPaused('blur',true));
    listen(window,'focus',()=>runtime.setPaused('blur',false));
    listen(document,'visibilitychange',()=>runtime.setPaused('hidden',document.hidden));
    listen(window,'pagehide',e=>e.persisted ? runtime.setPaused('page-cache',true) : dispose());
    listen(window,'pageshow',()=>runtime.setPaused('page-cache',false));
    app.once('destroy',dispose);
    listen(mute,'change',()=>setMuted(mute.checked,true));
    listen(id('master'),'input',e=>change({
      master:{muted:false,gainDb:fromPercent(e.target.valueAsNumber)}
    },true));
    for (const name of ['mechanical','ground']) {
      listen(id(name),'input',e=>change({buses:{
        ...runtime.getMix().buses, [name]:{muted:false,gainDb:fromPercent(e.target.valueAsNumber)}
      }},true));
    }
    listen(panel,'keydown',e=>{
      if (e.code==='Space' || e.code.startsWith('Arrow')) e.stopPropagation();
    });
    if (document.hidden) runtime.setPaused('hidden',true);
  }
  return {...runtime, setMuted};
}
