// Local transport tests. The in-memory RPC and both synthetic identities exist only in this test bundle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { writeFile, unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import inject from 'light-my-request';
import { getAppContext, defineApp } from '@byted-trae/trae-app-kit';
import { getAppRuntime } from '@byted-trae/trae-app-runtime';

async function loadServer() {
  const { outputFiles } = await build({
    entryPoints:[fileURLToPath(new URL('../server/main.ts', import.meta.url))],
    platform:'node', target:'node20', format:'esm', bundle:true, packages:'external', write:false,
    plugins:[{
      name:'fixture-login',
      setup(builder) {
        builder.onResolve({filter:/^@byted-trae\/trae-app-kit$/}, args =>
          args.namespace === 'fixture' ? {path:args.path, external:true} : {path:args.path,namespace:'fixture'});
        builder.onLoad({filter:/.*/,namespace:'fixture'}, () => ({
          contents:[
            "import { getAppContext } from '@byted-trae/trae-app-kit';",
            "export { defineApp } from '@byted-trae/trae-app-kit';",
            "export function getTraeContext() { const uid = getAppContext().subject;",
            "if (!uid) throw Error('login_required'); return {user:{uid, nickname:uid}}; }",
          ].join('\n'),
        }));
      },
    }],
  });
  const file = new URL('server-fixture-' + randomUUID() + '.mjs',import.meta.url);
  await writeFile(file,outputFiles[0].contents,{flag:'wx'});
  try { return await import(file.href); } finally { await unlink(file); }
}
const { appOptions, databaseStorage, BusinessError } = await loadServer();

function memoryRpc() {
  const records = new Map();
  async function rpc(name, params) {
    const subject = params.p_subject;
    assert.ok(subject);
    const previous = records.get(subject);
    if (name === 'valley_read_state') return structuredClone(previous ?? null);
    assert.equal(name, 'valley_write_state');
    assert.equal(params.p_state.revision, params.p_prev_revision + 1);
    if ((previous?.revision ?? 0) !== params.p_prev_revision) {
      throw new BusinessError('revision_conflict', 'revision_conflict', 409);
    }
    records.set(subject,structuredClone(params.p_state));
    return structuredClone(params.p_state);
  }
  return {records,rpc};
}

async function fixture(t, db = memoryRpc()) {
  const app = await defineApp({
    ...appOptions,
    registerRequest() {
      const {request,response} = getAppContext();
      response.locals.subject = request.get('x-fixture-subject');
    },
    storage:context => databaseStorage(context.subject,db.rpc),
  })(fileURLToPath(new URL('../dist/',import.meta.url)));
  const runtime = getAppRuntime(app);
  t.after(() => runtime.close());
  await runtime.ready();
  const headers = uid => uid ? {'x-fixture-subject':uid} : {};
  const http = async (uid,url,body,status=200) => {
    const response = await inject(app,{
      method:body ? 'POST' : 'GET', url,
      headers:{ ...headers(uid), 'content-type':'application/json' },
      ...(body ? {payload:body} : {}),
    });
    assert.equal(response.statusCode,status,response.payload.slice(0,256));
    assert.equal(response.headers['cache-control'],'private, no-store');
    return response.json();
  };
  const version = '2025-11-25';
  let count = 0;
  async function mcp(uid,method,params) {
    const id = ++count;
    const response = await inject(app,{
      method:'POST',url:'/__trae_mcp',
      headers:{
        host:'valley-fixture.invalid', accept:'application/json, text/event-stream',
        'content-type':'application/json','mcp-protocol-version':version,...headers(uid),
      },
      payload:{id,jsonrpc:'2.0',method,params},
    });
    assert.equal(response.statusCode,200,response.payload.slice(0,256));
    const packets = response.headers['content-type'].includes('text/event-stream')
      ? response.payload.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => JSON.parse(line.slice(5)))
      : [response.json()];
    const packet = packets.find(p => p.id === id);
    assert.equal(packet?.jsonrpc,'2.0');
    assert.equal(packet.error,undefined,packet.error?.message);
    return packet.result;
  }
  const init = await mcp(null,'initialize',{
    protocolVersion:version, capabilities:{},clientInfo:{name:'valley-fixture',version:'1'},
  });
  assert.equal(init.serverInfo.name,'microclimate-valley');
  const call = async (uid,name,args={},error=false) => {
    const result = await mcp(uid,'tools/call',{name,arguments:args});
    assert.equal(Boolean(result.isError),error,result.content?.[0]?.text);
    if (error) return result;
    assert.ok(result.structuredContent);
    return result.structuredContent;
  };
  return {http,mcp,call,db};
}

const a = 'viewer-A';
const b = 'viewer-B';
const weather = {wind:-0.25,rain:0.3,fog:0.6,temperature:0.18};
const camera = {to:'village', x:1456.8573274131, y:458.1918772, zoom:2.781854234};
const scene = {season:'winter',is_night:true,weather,camera};
const sync = applied_seq => ({
  ...scene, zone:'village', applied_seq, prosperity:8, village_tier:1, unlocked_wonders:['rainbow'],
  reason:'camera', expected_uid:a,
});
const bookmark = () => ({
  ...scene, event_id:randomUUID(), title:'初雪夜游', tags:['山谷'], expected_uid:a,
});

test('Kit HTTP MCP + Web | 登录拦截、首次空态、工具可见性、双账号隔离', async t => {
  const {http,mcp,call,db} = await fixture(t);
  const {tools} = await mcp(null,'tools/list',{});
  const byName = Object.fromEntries(tools.map(item => [item.name,item]));
  for (const name of ['sync_client_state','get_live_state','submit_postcard','read_state','open_app']) {
    assert.deepEqual(byName[name]._meta.ui.visibility,['app']);
  }
  for (const name of ['show_app','open_valley','direct_scene','get_current_scene','list_climate_bookmarks',
    'save_climate_bookmark','apply_climate_bookmark','list_wonders_guide']) {
    assert.ok(byName[name]._meta.ui.visibility.includes('model'));
  }
  assert.equal(byName.open_valley._meta.ui.resourceUri,byName.show_app._meta.ui.resourceUri);
  assert.equal(byName.list_climate_bookmarks.annotations.readOnlyHint,true);
  assert.equal(byName.delete_climate_bookmark.annotations.destructiveHint,true);
  assert.equal((await http(null,'/api/live',null,401)).code,'login_required');
  await call(null,'list_climate_bookmarks',{},true);
  assert.deepEqual(await http(a,'/api/me'),await call(a,'current_user'));
  const empty = await http(a,'/api/live');
  assert.deepEqual(empty,{uid:a,revision:0,seq:0,applied_seq:0,latest_bookmark:null,commands:[],unlocked_wonders:[]});
  assert.deepEqual(empty,await call(a,'get_live_state'));
  assert.equal(db.records.size,0);
  assert.equal((await http(b,'/api/bookmarks',bookmark(),409)).code,'account_changed');
  assert.equal((await http(a,'/api/bookmarks',{...bookmark(),uid:b},400)).code,'invalid_params');
  await call(a,'save_climate_bookmark',{title:'空态不能编造场景'},true);
  const saved = await http(a,'/api/bookmarks',bookmark());
  assert.deepEqual((await call(a,'list_climate_bookmarks')).bookmarks,[saved.bookmark]);
  assert.deepEqual((await call(b,'list_climate_bookmarks')).bookmarks,[]);
  assert.equal((await http(b,'/api/live')).latest_bookmark,null);
  await call(b,'apply_climate_bookmark',{id:saved.bookmark.id},true);
  assert.deepEqual([...db.records.keys()],[a]);
});

test('Kit | 自然语言工具下发，跨 Web 和 MCP 分批执行，拒绝迟到与未来回执', async t => {
  const {http,call} = await fixture(t);
  await call(a,'direct_scene',{steps:[{op:'set_weather',value:{fog:1.1}}]},true);
  await call(a,'direct_scene',{steps:[{op:'camera_move',value:{}}]},true);
  await call(a,'direct_scene',{steps:[{op:'set_weather',value:{temperature:20}}]},true);
  const opened = await call(a,'open_valley',{season:'winter',is_night:true});
  assert.equal(opened.seq,1);
  assert.equal(opened.applied_seq,0);
  const steps = [{op:'set_weather',value:weather},{op:'camera_move',value:camera}];
  const pending = await call(a,'direct_scene',{steps,narration:'雪夜'});
  assert.equal(pending.status,'pending');
  assert.equal(pending.seq,2);
  const live = await http(a,'/api/live');
  assert.deepEqual(live.commands,[
    {op:'set_season',value:'winter'}, {op:'set_day_night',value:{isNight:true}}, ...steps,
  ]);
  assert.equal(live.narration,'雪夜');
  assert.deepEqual((await http(a,'/api/live?since_seq=1')).commands,steps);
  assert.deepEqual(await call(a,'get_live_state',{since_seq:1}),await http(a,'/api/live?since_seq=1'));
  assert.equal((await call(a,'get_current_scene')).scene,null);
  assert.equal((await http(a,'/api/sync',sync(3),409)).code,'invalid_receipt');
  assert.equal((await http(b,'/api/sync',sync(1),409)).code,'account_changed');
  const first = await http(a,'/api/sync',{...sync(1),prosperity:1234.5});
  assert.deepEqual(first.commands,steps);
  assert.equal(first.applied_seq,1);
  await call(a,'save_climate_bookmark',{title:'不能误存待执行的天气'},true);
  const applied = await call(a,'sync_client_state',{...sync(2),unlocked_wonders:['fireflies']});
  assert.equal(applied.seq,2);
  assert.equal(applied.applied_seq,2);
  assert.deepEqual(applied.commands,[]);
  assert.deepEqual(new Set(applied.unlocked_wonders), new Set(['rainbow','fireflies']));
  const stale = await http(a,'/api/sync',{...sync(1),camera:{...camera,x:999}});
  assert.deepEqual(stale,applied);
  const latest = await call(a,'get_current_scene');
  assert.equal(latest.scene.camera.x,camera.x);
  assert.equal(latest.status,'idle');
  assert.deepEqual((await http(b,'/api/live')).commands,[]);
  const moved = { ...camera, x:1789.29405, zoom:1.4395 };
  await http(a,'/api/sync',{...sync(2),camera:moved});
  const saved = await call(a,'save_climate_bookmark',{title:'手调后收藏'});
  assert.deepEqual(saved.bookmark.camera,moved);
  assert.deepEqual(saved.bookmark.weather,weather);
  const guide = await call(a,'list_wonders_guide',{status:'unlocked'});
  assert.equal(guide.items.length,2);
  assert.equal(guide.total_count,24);
});

test('Kit | 快存完整快照，重开恢复，Agent 读出同一书签，再次应用并确认', async t => {
  const db = memoryRpc();
  const {http,call} = await fixture(t,db);
  await http(a,'/api/sync',sync(0));
  const input = bookmark();
  input.camera = {...camera, x:1340.2398, y:512.009, zoom:1.29113};
  input.weather = {...weather,wind:-0.5678};
  const {bookmark:saved} = await http(a,'/api/bookmarks',input);
  assert.deepEqual(saved.camera,input.camera);
  assert.deepEqual(saved.weather,input.weather);
  // 与当前页面无共享内存，仅通过持久化 RPC 复用同一数据。
  const reopened = await fixture(t,db);
  const loaded = await reopened.http(a,'/api/live');
  assert.deepEqual(loaded.latest_bookmark,saved);
  assert.deepEqual((await reopened.call(a,'open_app')).bookmarks,[saved]);
  const agent = await reopened.call(a,'list_climate_bookmarks',{query:'初雪',season:'winter'});
  assert.deepEqual(agent.bookmarks,[saved]);
  assert.deepEqual((await reopened.call(a,'list_climate_bookmarks',{season:'spring'})).bookmarks,[]);
  const result = await reopened.call(a,'apply_climate_bookmark',{id:saved.id});
  assert.equal(result.status,'pending');
  const pending = await http(a,'/api/live');
  assert.deepEqual(pending.commands,[
    {op:'set_season',value:input.season}, {op:'set_day_night',value:{isNight:input.is_night}},
    {op:'camera_move',value:input.camera}, {op:'set_weather',value:input.weather},
  ]);
  await reopened.http(a,'/api/sync',{...sync(result.seq),camera:input.camera,weather:input.weather});
  assert.deepEqual((await call(a,'get_current_scene')).scene.camera,input.camera);
  assert.deepEqual((await call(a,'get_live_state')).commands,[]);
  const targeted = await call(a,'open_valley',{camera,weather});
  assert.deepEqual(targeted.pending[0].commands,[{op:'camera_move',value:camera},{op:'set_weather',value:weather}]);
  await call(a,'submit_postcard',{title:'雪夜',season:'winter',scene_seq:result.seq});
  const {recent_postcards} = await call(a,'list_climate_bookmarks');
  assert.equal(recent_postcards[0].title,'雪夜');
  assert.equal(Object.hasOwn(recent_postcards[0],'image_base64'),false);
});

test('RPC | 并发同一事件只写一次，冲突重放保留独立编辑及待执行指令，拒绝改写或复活书签', async t => {
  const db = memoryRpc();
  const storage = () => databaseStorage(a,db.rpc);
  const input = bookmark();
   await assert.rejects(databaseStorage(undefined,db.rpc).read(),{code:'login_required'});
  const first = await storage().read();
  const stale = await storage().read();
  await storage().save({...first,revision:1});
  await assert.rejects(storage().save({...stale,revision:1}),{code:'revision_conflict'});
  await assert.rejects(databaseStorage(a,async () => ({...first,revision:1,seq:123})).save({...first,revision:1}),
    {code:'storage_mismatch'});
  assert.equal(db.records.get(a).revision,1);
  const {http,call} = await fixture(t,db);
  const save = () => http(a,'/api/bookmarks',input);
  const results = await Promise.all([save(),save(),save()]);
  assert.deepEqual(results[0],results[1]);
  assert.deepEqual(results[1],results[2]);
  assert.equal(db.records.get(a).bookmarks.length,1);
  assert.equal(db.records.get(a).revision,2);
  assert.equal((await http(a,'/api/bookmarks',{...input,title:'不同内容'},409)).code,'event_conflict');
  const id = input.event_id;
  await Promise.all([
    call(a,'direct_scene',{steps:[{op:'set_weather',value:{fog:0.1}}]}),
    call(a,'update_climate_bookmark',{id,title:'雪夜'}),
    http(a,'/api/bookmarks',bookmark()),
  ]);
  const after = await call(a,'list_climate_bookmarks');
  assert.equal(after.revision,5);
  assert.equal(after.bookmarks.length,2);
  assert.equal(after.bookmarks.find(item=>item.id===id).title,'雪夜');
  assert.equal((await http(a,'/api/live')).commands.length,1);
  await call(a,'delete_climate_bookmark',{ids:[id]});
  assert.equal((await http(a,'/api/bookmarks',input,404)).code,'not_found');
  assert.equal((await call(a,'list_climate_bookmarks')).bookmarks.length,1);
});
