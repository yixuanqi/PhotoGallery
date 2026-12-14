// Execute all shipped scene modules. No canvas pixels, audio, Kit or network in this test.
import { transformSync } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const source = name => readFileSync(new URL('../web/valley/' + name, import.meta.url), 'utf8');
const page = source('index.html');
const entries = [...page.matchAll(/<script src="(src\/\w+\.js)"><\/script>/g)].map(m=>m[1]);

function mount(width=1100, height=650, bar=0) {
  const noop = () => {};
  const style = { setProperty(k,v){this[k]=v;}, getPropertyValue(k){return this[k]||'';} };
  const gradient = () => ({addColorStop:noop});
  const pixels = (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  const drawing = new Proxy({createImageData:pixels, getImageData:(x,y,w,h)=>pixels(w,h),createRadialGradient:gradient,createLinearGradient:gradient},
    {get:(o,k)=>o[k] ?? noop});
  function element(id) {
    const events = new Map(), classes = new Set();
    return {
      id, style:{...style}, parentElement:id==='parent'?null:element('parent'), dataset:{},
      getContext:()=>drawing,
      getBoundingClientRect:()=>({top:bar,left:0,width,height:height-bar}),
      classList:{
        add:k=>classes.add(k), remove:k=>classes.delete(k), contains:k=>classes.has(k),
        toggle:(k,on)=>on?classes.add(k):classes.delete(k),
      },
      setAttribute(k,v){this[k]=v;}, getAttribute(k){return this[k];},
      addEventListener(k,fn) { if (!events.has(k)) events.set(k,[]); events.get(k).push(fn); },
      emit(k,e) { assert.ok(events.has(k), id + ' should handle ' + k); for (const fn of events.get(k)) fn({target:this,preventDefault:noop,...e}); },
    };
  }
  const elements = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,element(id)]));
  const get = id => elements.get(id) || null;
  const document = {
    ...element('document'),body:element('body'),documentElement:element('html'),
    getElementById:get,createElement:element, querySelectorAll:()=>[],
  };
  document.documentElement.style.setProperty('--host-bar',bar+'px');
  const win = {innerWidth:width,innerHeight:height, Math, document, navigator:{userAgent:'Node'},
    addEventListener:noop, requestAnimationFrame:noop, setTimeout:noop, clearTimeout:noop,
    performance:{now:()=>2000}, console};
  win.window = win;
  const scope = createContext(win);
  assert.equal(entries.length,24);
  for (const file of entries) {
    let code = source(file);
    // Expose the closure for fixed-step camera updates without advancing climate or drawing.
    if (file==='src/main.js') code=code.replace('global.WeatherValleyAPI = {','global.probe={camera,sim};global.WeatherValleyAPI = {');
    runInContext(code, scope, {filename:file,timeout:12000});
  }
  const {camera, sim} = win.probe;
  const settle = () => { for (let n=0;n<180;n++) camera.update(1/60); };
  return {get,camera,sim,settle,api:win.WeatherValleyAPI,director:win.WeatherValley.director,engine:win.WeatherValley};
}

const winter = {seq:4, commands:[
  {op:'set_season',value:'winter'},
  {op:'set_day_night',value:{isNight:true}},
  {op:'camera_move',value:{to:'lake'}},
  {op:'set_weather',value:{wind:0.2,rain:0,fog:0.31,temperature:0.18}},
]};

test('director waits for a successful batch and will not replay duplicate or stale instructions',()=>{
  const {director,api,settle}=mount();
  assert.equal(director.applyDirectorPayload({seq:4,commands:[{op:'trigger_wonder_preset',value:{id:'unknown'}}]}),false);
  assert.equal(director.getLastSeq(),-1);
  assert.equal(director.applyDirectorPayload(winter),true);
  assert.equal(director.getLastSeq(),4);
  settle();
  const s = api.getSnapshot();
  assert.equal(s.season,'winter');
  assert.equal(s.isNight,true);
  assert.equal(s.temperature,0.18);
  assert.equal(s.fog,0.31);
  assert.equal(s.rain,0);
  assert.equal(s.wind,44);
  assert.deepEqual({...s.camera},{x:3410,y:472,zoom:1.04});
  for (const seq of [4,3]) assert.equal(director.applyDirectorPayload({seq,commands:[{op:'set_season',value:'spring'}]}),false);
  assert.equal(api.getSnapshot().season,'winter');
});

// Exercise the same snapshot-to-bookmark conversion as the hosted page. Stop at
// the outgoing request boundary. Server tests cover persistence and identity.
function captureOnClick({engine,api,get}) {
  const ts = source('../main.ts');
  const start = ts.indexOf('const bound =');
  const end = ts.indexOf('function updateControls()',start);
  assert.ok(start >= 0 && end > start);
  const code = transformSync(ts.slice(start,end),{loader:'ts',target:'es2022'}).code;
  const convert = runInContext(code+'\nscene;',createContext({}));
  let result;
  engine.traeBridge = {quickSaveCurrentBookmark(){ result = convert(api.getSnapshot()); }};
  get('btnTraeBookmark').emit('click');
  assert.ok(result);
  return structuredClone(result);
}

test('desktop left-button drag and zoom survive bookmark capture and a new engine instance',()=>{
  const first=mount(1100,694,44);
  const {api,director,get,settle,sim} = first;
  assert.equal(director.applyDirectorPayload(winter),true);
  settle();
  const lake=api.getSnapshot().camera;
  assert.equal(lake.x,3410);
  get('btnHandMode').emit('click');
  const canvas=get('valleyCanvas');
  for (const [k,x,y] of [['pointerdown',500,246],['pointermove',624,215],['pointerup',624,215]]) {
    canvas.emit(k,{button:0,pointerType:'mouse',pointerId:1,clientX:x,clientY:y});
  }
  settle();
  const moved=api.getSnapshot().camera;
  assert.ok(moved.x<lake.x-100 && moved.y>lake.y+20,JSON.stringify(moved));
  get('btnZoomIn').emit('click');
  settle();
  assert.ok(api.getSnapshot().camera.zoom > moved.zoom);
  assert.equal(director.applyDirectorPayload({seq:5,commands:[{op:'set_weather',value:{wind:-0.35,rain:0.68}}]}),true);
  assert.ok(sim.clouds.some(c=>c.autoPouring && Math.abs(c.x-moved.x)<=420));
  const saved=captureOnClick(first);
  assert.equal(saved.season,'winter');
  assert.equal(saved.is_night,true);
  assert.equal(saved.camera.to,'alpine');
  assert.equal(saved.camera.x,moved.x);
  assert.deepEqual(saved.weather,{wind:-0.35,rain:0.68,fog:0.31,temperature:0.18});
  api.dispose();
  const reopened = mount();
  assert.notEqual(reopened.api.getSnapshot().camera.x,saved.camera.x);
  reopened.api.restoreBookmark(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(captureOnClick(reopened),saved);
  reopened.settle();
  assert.deepEqual(captureOnClick(reopened),saved);
  assert.equal(reopened.director.getLastSeq(),-1);
  assert.equal(reopened.sim.playerWindBias + reopened.sim.breezeWind,-77);
});

test('compact zoom is captured at 2.25 and a wider view clamps to its own limits',()=>{
  const app=mount(800,390);
  app.director.applyDirectorPayload(winter);
  app.settle();
  for(let i=0;i<14;i++) app.get('btnZoomIn').emit('click');
  app.settle();
  const saved=captureOnClick(app);
  assert.equal(saved.camera.zoom,2.25);
  app.api.moveCamera({to:'bay'});
  app.settle();
  app.api.restoreBookmark(saved);
  assert.deepEqual(captureOnClick(app),saved);
  app.camera.setViewport(1100,650);
  app.api.restoreBookmark(saved);
  assert.equal(app.api.getSnapshot().camera.zoom,1.85);
  assert.equal(app.api.getSnapshot().camera.x,3410);
  assert.equal(saved.camera.zoom,2.25);
});
