// Exercise the actual controller, view and schemas in a clean JS environment.
// Replace only the SDK transport, clock, DOM and drawing engine. No server or network is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, webcrypto } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { setImmediate as flush } from 'node:timers/promises';
import { build } from 'esbuild';

const bundle = await build({
  absWorkingDir:fileURLToPath(new URL('../',import.meta.url)),
  entryPoints:['web/main.ts'], bundle:true, write:false,
  platform:'browser', format:'iife', target:'es2020',
  plugins:[{
    name:'in-memory-client',
    setup(builder) {
      builder.onResolve({filter:/^(?:\.\/scene\.js|@byted-trae\/trae-app-kit\/web)$/},
        args => ({path:args.path,namespace:'fixture'}));
      builder.onLoad({filter:/.*/,namespace:'fixture'},args => ({
        contents:args.path.includes('scene') ? 'export function mountScene(){}' :
          'export function mountApp(config){return window.mount(config)}'
      }));
    },
  }],
});

class ElementStub extends EventTarget {
  constructor(id) {
    super();
    this.id = id;
    this.hidden = false;
    this.attributes = {};
    const classes = new Set();
    this.classList = {
      contains:key=>classes.has(key),
      toggle:(key,on)=>on ? classes.add(key) : classes.delete(key),
      add:key=>classes.add(key),
    };
    const style = {};
    this.style = {setProperty:(k,v)=>{style[k]=v;},getPropertyValue:k=>style[k]};
  }
  setAttribute(key,value) { this.attributes[key]=value; }
  toggleAttribute(key,value) { this.attributes[key]=value; }
  closest() { return null; }
}

function clock() {
  let now = 100000, id = 0;
  const tasks = new Map();
  function set(fn,ms,period=0) {
    tasks.set(++id,{fn,time:now+ms,period});
    return id;
  }
  const clear = key=>tasks.delete(key);
  async function advance(ms) {
    const until = now + ms;
    await flush();
    for (let i=0; i<100; i++) {
      const next = [...tasks.entries()].sort((a,b)=>a[1].time-b[1].time)[0];
      if (!next || next[1].time>until) { now=until; return; }
      const [key,task] = next;
      now=task.time;
      if (!task.period) clear(key);
      else task.time+=task.period;
      task.fn();
      await flush();
    }
    throw Error('Unbounded client timer loop');
  }
  return {
    advance, count:()=>tasks.size,
    timers:{setTimeout:set,clearTimeout:clear,setInterval:(fn,ms)=>set(fn,ms,ms),clearInterval:clear},
    Date:class extends Date { static now() { return now; } },
  };
}

function mount(mode,guest=false) {
  const timer = clock();
  const nodes = new Map();
  function el(id) {
    if (!nodes.has(id)) nodes.set(id,new ElementStub(id));
    return nodes.get(id);
  }
  const doc=Object.assign(el('document'),{body:el('body'),documentElement:el('root'),querySelector:()=>null,getElementById:el});
  const observer = class { observe(){} disconnect(){} };
  const scene = {
    season:'spring',zone:'village',camera:{x:1250,y:472,zoom:1.03},isNight:false,
    wind:21,rain:.2,fog:.17,temperature:.6,villageTier:1,prosperity:100,unlockedIds:[],
    unlockedCount:0,totalWonders:24,cinemaMode:false,
  };
  const startup = {
    id:randomUUID(),title:'霜岸',season:'winter',is_night:true,camera:{to:'forest',x:2251,y:444,zoom:1.13},
    weather:{wind:1,temperature:.34,fog:.61,rain:0},created_at:new Date().toISOString(),
  };
  const live = {
    uid:'user-a',revision:2,seq:1,commands:[{op:'set_weather',value:{rain:.3}}],
    unlocked_wonders:[],applied_seq:0,latest_bookmark:startup,
  };
  const trace=[], requests=[], reads=[];
  const state = {failSave:true,failScene:false,disposed:false,switched:false};
  const api = {
    getSnapshot(){ if (state.failScene) throw Error('No snapshot'); return scene; },
    restoreBookmark(b) {
      trace.push('restore');
      scene.camera={x:b.camera.x,y:b.camera.y,zoom:b.camera.zoom};
      scene.zone=b.camera.to;
      scene.season=b.season;
      scene.isNight=b.is_night;
    },
    dispose(){state.disposed=true;},
    importUnlockedWonders(){},
  };
  const director = {
    applyDirectorPayload(p) {
      trace.push('command_'+p.seq);
      scene.rain=p.commands.at(-1).value.rain;
      return true;
    },
  };
  function route(name,input) {
    if (mode==='web') name={'/api/sync':'sync_client_state','/api/bookmarks':'save_climate_bookmark'}[name];
    assert.equal(input.expected_uid,'user-a');
    if (name==='sync_client_state') {
      live.applied_seq=input.applied_seq;
      live.commands=[];
      live.revision++;
      trace.push('sync_'+input.applied_seq);
      return structuredClone(live);
    }
    assert.equal(name,'save_climate_bookmark');
    requests.push(structuredClone(input));
    if (state.failSave) throw Error('Request lost');
    const {event_id,expected_uid,...fields}=input;
    live.latest_bookmark={id:event_id,...fields,created_at:new Date().toISOString()};
    return {bookmark:live.latest_bookmark,revision:++live.revision};
  }
  function mountClient(config) {
    state.kit=config;
    return {
      ready:Promise.resolve(),mode,
      async read({path,tool,arguments:args}) {
        reads.push(tool);
        if (guest) throw Object.assign(new Error('Guest'),{status:401});
        if (tool==='current_user') {
          assert.equal(path,'/api/me');
          return {uid:'user-a'};
        }
        assert.equal(tool,'get_live_state');
        assert.equal(path,'/api/live?since_seq='+args.since_seq);
        const result=structuredClone(live);
        if (args.since_seq>=live.seq) result.commands=[];
        return result;
      },
      async callTool({name,arguments:input}) {
        assert.equal(mode,'host');
        return {structuredContent:route(name,input)};
      },
      dispose:()=>config.onDispose(),
    };
  }
  const browser=Object.assign(el('window'),{
    WeatherValleyAPI:api,WeatherValley:{director},mount:mountClient,...timer.timers,
  });
  const context={
    window:browser,document:doc,location:{
      reload:()=>{state.switched=true;},assign:url=>{state.url=url;},pathname:'/valley',search:'?from=web',
    },
    AbortController,ResizeObserver:observer,MutationObserver:observer,Headers,Date:timer.Date,...timer.timers,
    crypto:{getRandomValues:t=>webcrypto.getRandomValues(t)},
    async fetch(url,options) {
      assert.equal(mode,'web');
      assert.equal(options.credentials,'same-origin');
      assert.equal(options.method,'POST');
      const data=route(url,JSON.parse(options.body));
      return {ok:true,json:async()=>data};
    },
  };
  runInNewContext(bundle.outputFiles[0].text,context);
  const save=()=>browser.WeatherValley.traeBridge.quickSaveCurrentBookmark();
  return {timer,el,scene,trace,state,live,requests,save,reads,kit:state.kit};
}

for (const mode of ['host','web']) {
  test(mode+' client restores before directing, confirms once and guards user identity',async()=>{
    const {timer,el,scene,trace,state,live,requests,save,kit} = mount(mode);
    await timer.advance(75);
    assert.deepEqual(trace,['restore','command_1']);
    await timer.advance(510);
    assert.deepEqual(trace,['restore','command_1','sync_1']);
    scene.camera.x=2750;
    live.seq++;
    live.revision++;
    live.commands=[{op:'set_weather',value:{rain:.4}}];
    kit.onResult({});
    await timer.advance(160);
    assert.equal(trace.at(-1),'command_2');
    assert.equal(scene.camera.x,2750);
    kit.onResult({});
    await timer.advance(140);
    assert.equal(trace.filter(x=>x==='command_2').length,1);

    state.failScene=true;
    save();
    assert.match(el('cloudState').textContent,/场景读取失败/);
    state.failScene=false;
    save();
    await timer.advance(35);
    assert.equal(el('btnTraeBookmark').textContent,'重试收藏');
    scene.camera.x=2999;
    state.failSave=false;
    save();
    await timer.advance(40);
    assert.equal(requests.length,2);
    assert.deepEqual(requests[0],requests[1]);
    assert.equal(requests[1].camera.x,2750);
    assert.equal(requests[1].expected_uid,'user-a');
    assert.equal(el('savedScene').hidden,false);
    assert.match(el('savedCamera').textContent,/2750/);
    assert.ok(el('savedTitle').textContent.includes(requests[1].event_id.slice(0,8)));
    el('restoreScene').dispatchEvent(new Event('click'));
    assert.equal(scene.camera.x,2750);
    live.uid='user-b';
    kit.onResult({});
    await timer.advance(160);
    assert.ok(state.switched && state.disposed);
    assert.equal(timer.count(),0);
    assert.equal(el('savedTitle').textContent,'');
  });
}

test('web guests see a one-click login affordance and no cloud data',async()=>{
  const {timer,el,reads,state,save,requests,kit}=mount('web',true);
  await timer.advance(100);
  assert.equal(el('cloudLogin').hidden,false);
  assert.equal(el('btnTraeBookmark').textContent,'一键登录');
  save();
  assert.equal(state.url,'/__trae_app_oauth/login?return_to=%2Fvalley%3Ffrom%3Dweb');
  assert.deepEqual(reads,['current_user']);
  assert.equal(requests.length,0);
  kit.onDispose();
  assert.equal(timer.count(),0);
});
