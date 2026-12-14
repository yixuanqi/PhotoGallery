import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {BrewEngine} from '../shared/brew-v46.js';

const compiled = await build({
  entryPoints:[fileURLToPath(new URL('../web/sync.ts',import.meta.url))],
  write:false, bundle:true, format:'esm', platform:'node',
});
const {TastingSync} = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
function pour() {
  const b = new BrewEngine('keemun');
  b.addTea(3);
  b.kettleTemp = 95;
  b.addWater(140);
  for (let i=0;i<400;i++) b.step(0.05);
  b.pourToTasting(70);
  return b.finishTastingPour();
}
const empty = {sessionId:'A',revision:1,latestTasting:null};
const saved = t => ({...empty,revision:2,latestTasting:{...t,createdAt:new Date().toISOString()}});
const fail = async () => {throw Error('offline');};
function setup(io) {
  const views=[];
  let resets=0;
  const sync = new TastingSync(io, v => views.push(v), () => resets++);
  sync.accept(empty);
  return {sync,views,view:()=>views.at(-1),resets:()=>resets};
}

test('T06 / lost receipt after commit is confirmed by rereading, never by resubmission', async () => {
  const t=pour();
  let calls=0;
  const {sync,view}=setup({write:()=>{calls++;return fail();},read:async()=>saved(t)});
  await sync.record(t);
  await sync.record(t);
  assert.equal(calls,1);
  assert.equal(view().phase,'saved');
  assert.equal(view().last.eventId,t.eventId);
});
test('T06 / offline retry waits for explicit reconciliation and keeps original event and revision',async()=>{
  let online=false;
  const t=pour(),requests=[];
  const {sync,view}=setup({
    read:async()=>online ? empty : fail(),
    write:async r=>{requests.push(r);return online ? saved(t) : fail();},
  });
  await sync.record(t);
  assert.equal(view().phase,'retry');
  assert.equal(view().last,null);
  online=true;
  await sync.refresh();
  assert.equal(view().phase,'saved');
  assert.equal(requests.length,2);
  assert.deepEqual(requests[0],requests[1]);
  assert.equal(requests[0].tasting.eventId,t.eventId);
});
test('T07 / consecutive pours use distinct snapshots and serialize their revisions',async()=>{
  const a=pour(), b=pour();
  const requests=[];
  let complete;
  const {sync,view}=setup({read:fail,write:r=>{
    requests.push(r);
    if (requests.length===1) return new Promise(resolve=>{complete=resolve;});
    return Promise.resolve({...saved(b),revision:3});
  }});
  const first=sync.record(a);
  await sync.record(b);
  assert.equal(requests.length,1);
  complete(saved(a));
  await first;
  assert.deepEqual(requests.map(r=>r.expectedRevision),[1,2]);
  assert.equal(view().last.eventId,b.eventId);
});
test('T08 / server conflict never rebases an old pour over a different cup',async()=>{
  const newer=saved(pour());
  let writes=0;
  const {sync,view}=setup({read:async()=>newer,write:()=>{writes++;return fail();}});
  await sync.record(pour());
  assert.equal(view().phase,'conflict');
  assert.deepEqual(view().last,newer.latestTasting);
  await sync.refresh();
  assert.equal(writes,1);
});
test('T10 / expired identity removes personal data and pending writes',async()=>{
  const {sync,view,resets}=setup({read:async()=>empty,write:async()=>{throw {status:401};}});
  sync.accept(saved(pour()));
  await sync.record(pour());
  assert.equal(view().phase,'login');
  assert.equal(view().last,null);
  assert.equal(resets(),1);
  await sync.refresh();
  assert.equal(view().last,null);
});
test('T12 / late A receipt never changes B, retry does not transfer across owners',async()=>{
  let finish;
  let calls=0;
  const other={...empty,sessionId:'B'};
  const {sync,view,resets}=setup({read:async()=>other,write:()=>new Promise(resolve=>{calls++;finish=resolve;})});
  const t=pour(),saving=sync.record(t);
  sync.accept(other);
  finish(saved(t));
  await saving;
  await sync.refresh();
  assert.equal(view().last,null);
  assert.equal(resets(),1);
  assert.equal(calls,1);
});
test('T12 / a pour completed before authentication never uploads after login',async()=>{
  let calls=0;
  const sync=new TastingSync({read:async()=>empty,write:()=>{calls++;return fail();}},()=>{});
  await sync.record(pour());
  await sync.refresh();
  assert.equal(calls,0);
});
