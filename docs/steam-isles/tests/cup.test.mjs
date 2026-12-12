import assert from 'node:assert/strict';
import test from 'node:test';
import {match,play,ready,step} from '../bay/match.js';
import {deadline} from '../bay/tides.js';
import {sides} from '../bay/expedition.js';
import {createCup,nextRound,recordRound,standings,loadCup,saveCup,clearCup} from '../bay/cup.js';

const key='steam-isles.cup.v1';
const fresh=()=>createCup('duck','isles','standard','chase',0);
const finish=Math.round((deadline+ready)/step);
const standingsOf=rows=>rows.map(r=>[r.team,r.rank,r.points]);

function open(cup,i=nextRound(cup)) {
  const {mapId,model,seed}=cup.rounds[i];
  return match(cup.team,seed,'brawl',mapId,model,cup.rule);
}

function ended(cup,winner='duck',reason='beacon',scores=[12,7,3,1],out=[],ticks=16000) {
  const g=open(cup);
  Object.assign(g,{winner,reason,ticks,time:ticks*step,elapsed:ticks*step-ready});
  for (const [i,base] of g.bases.entries()) {
    if (out[i]) base.out=out[i];
    g.beacon.scores[base.team]=scores[i];
  }
  return g;
}

function withStorage(callback) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const data=new Map([['steam-isles.survival.v1.bay.standard','untouched']]);
  const storage={
    getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),
    removeItem:k=>data.delete(k),
  };
  try {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
    clearCup();
    callback(data,storage);
    assert.equal(data.get('steam-isles.survival.v1.bay.standard'),'untouched');
  } finally {
    storage.removeItem=k=>data.delete(k);
    clearCup();
    if (old) Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  }
}

test('a cup fixes its team and rule, alternates maps and gives retries the same independent seeds',()=>{
  for (const first of ['isles','ferry']) for (const team of sides) {
    const args=[team,first,'heavy','classic',0xffffffff];
    const cup=createCup(...args);
    assert.deepEqual(cup,createCup(...args));
    assert.equal(cup.team,team);
    assert.equal(cup.rule,'classic');
    assert.deepEqual(cup.rounds.map(r=>r.mapId),[first,first==='isles'?'ferry':'isles',first]);
    assert.equal(cup.rounds[0].seed,0xffffffff);
    assert.equal(new Set(cup.rounds.map(r=>r.seed)).size,3);
    assert.equal(nextRound(cup),0);
    assert.ok(standings(cup).every(r=>r.rank===1 && r.points===0));
    assert.deepEqual(open(cup).units,open(cup).units);
  }
});

test('recording requires the current finished round and accepts a changed car only between rounds',()=>{
  const cup=fresh();
  assert.ok(!recordRound(cup,0,open(cup)));
  const g=ended(cup);
  for (const invalid of [{team:'bear'},{mapId:'ferry'},{mode:'castle'},{seed:1},{model:'swift'},
    {offset:205},{winner:'bear'},{reason:'eliminated'},{beacon:{...g.beacon,chase:false}}]) {
    assert.equal(recordRound(cup,0,{...g,...invalid}),false);
  }
  assert.ok(!recordRound(cup,1,g));
  assert.ok(recordRound(cup,0,g));
  assert.ok(!recordRound(cup,0,g));
  cup.rounds[1].model='swift';
  assert.equal(open(cup).model,'swift');
  assert.ok(recordRound(cup,1,ended(cup)));
  assert.ok(!recordRound(cup,2,g),'a stale finish on the same island must not count twice');
  assert.ok(recordRound(cup,2,ended(cup)));
  assert.equal(nextRound(cup),3);
  assert.ok(!recordRound(cup,3,g));
  assert.equal(standings(cup)[0].points,15);
});

test('deadlines rank survivors by exact progress and give equal scores equal points',()=>{
  const cup=fresh();
  const g=ended(cup,'draw','control',[8,8,11,8-step/4],[0,0,15700],finish);
  assert.ok(recordRound(cup,0,g));
  const {seconds,rows}=cup.rounds[0].result;
  assert.equal(seconds,deadline);
  assert.deepEqual(standingsOf(rows),[['duck',1,5],['bear',1,5],['squirrel',3,2],['rabbit',4,1]]);
  assert.equal(rows[2].score,8-step/4);
  assert.deepEqual(standings(cup).map(r=>r.rank),[1,1,3,4]);
});

test('same-tick knockouts share placement, including a simultaneous last loss',()=>{
  const cup=fresh();
  const g=ended(cup,'rabbit','eliminated',[11,3,0,0],[16000,16000,0,15000]);
  assert.ok(recordRound(cup,0,g));
  assert.deepEqual(standingsOf(cup.rounds[0].result.rows),
    [['rabbit',1,5],['duck',2,3],['bear',2,3],['squirrel',4,1]]);
  assert.equal(cup.rounds[0].result.seconds,265);
  const draw=ended(cup,'draw','draw',[0,0,0,0],[400,400,400,400],400);
  assert.ok(recordRound(cup,1,draw));
  assert.ok(cup.rounds[1].result.rows.every(r=>r.rank===1 && r.points===5));
  assert.deepEqual(standingsOf(standings(cup)),
    [['rabbit',1,10],['duck',2,8],['bear',2,8],['squirrel',4,6]]);
});

test('a first-round start and each completed prefix reload independently, clearing at the final',()=>{
  withStorage(data=>{
    const cup=fresh();
    assert.ok(saveCup(cup));
    assert.deepEqual(loadCup(),cup);
    for (let i=0;i<3;i++) {
      cup.rounds[i].model=['standard','heavy','swift'][i];
      assert.ok(saveCup(cup));
      const restored=loadCup();
      assert.deepEqual(restored,cup);
      assert.equal(nextRound(restored),i);
      assert.ok(recordRound(cup,i,ended(cup)));
      assert.equal(nextRound(loadCup()),i);
      assert.ok(saveCup(cup));
    }
    assert.equal(loadCup(),null);
    assert.ok(!data.has(key));
  });
});

test('damaged or inconsistent schedules, forged scores and unrecognised names cannot be resumed',()=>{
  withStorage(data=>{
    const cup=fresh();
    assert.ok(recordRound(cup,0,ended(cup)));
    for (const raw of ['','{','false','null','[]','{}','{"rounds":[null,null,null]}']) {
      data.set(key,raw);
      assert.equal(loadCup(),null);
    }
    for (const mutate of [
      c=>c.team='<img>', c=>c.rule='score', c=>c.seed=-1, c=>c.rounds.pop(),
      c=>c.rounds[0].mapId='bay', c=>c.rounds[2].seed++, c=>c.rounds[1].model='__proto__',
      c=>c.rounds[1].model=['swift'], c=>c.rounds[1].mapId='isles',
      c=>c.rounds[2].result=c.rounds[0].result, c=>c.rounds[0].result.winner='rabbit',
      c=>c.rounds[0].result.reason='draw', c=>c.rounds[0].result.seconds++,
      c=>Object.assign(c.rounds[0].result,{ticks:(ready+220)/step,seconds:220}),
      c=>Object.assign(c.rounds[0].result,{ticks:(ready+224)/step,seconds:224}),
      c=>c.rounds[0].result.rows[1].rank=1, c=>c.rounds[0].result.rows[0].points=99,
      c=>c.rounds[0].result.rows[0].team='bear', c=>c.rounds[0].result.rows[0].score=11,
      c=>c.rounds[0].result.rows[1].score=12, c=>c.rounds[0].result.rows[1].out=18000,
      c=>c.rounds[0].result.rows.reverse(),
    ]) {
      const bad=structuredClone(cup);
      mutate(bad);
      data.set(key,JSON.stringify(bad));
      assert.equal(loadCup(),null,String(mutate));
      assert.equal(saveCup(bad),false,String(mutate));
    }
  });
});

test('blocked or full storage keeps the latest snapshot and honours failed deletions in memory',()=>{
  withStorage((data,storage)=>{
    const cup=fresh();
    assert.ok(saveCup(cup));
    const old=data.get(key);
    const blocked=()=>{throw Error('blocked');};
    storage.setItem=storage.removeItem=blocked;
    cup.rounds[0].model='heavy';
    assert.equal(saveCup(cup),false);
    assert.deepEqual(loadCup(),cup);
    cup.rounds[0].model='swift';
    assert.equal(loadCup().rounds[0].model,'heavy');
    assert.equal(clearCup(),false);
    assert.equal(data.get(key),old);
    assert.equal(loadCup(),null);
    storage.getItem=blocked;
    assert.equal(saveCup(cup),false);
    assert.deepEqual(loadCup(),cup);
  });
});

test('three real matches settle, changing models after reload without double credit',()=>{
  withStorage(()=>{
    let cup=createCup('rabbit','ferry','swift','chase',47);
    for (let i=0;i<3;i++) {
      cup.rounds[i].model=['swift','standard','heavy'][i];
      assert.ok(saveCup(cup));
      cup=loadCup();
      const g=open(cup);
      while (!g.winner && g.ticks<=finish) play(g);
      assert.ok(recordRound(cup,i,g));
      assert.ok(!recordRound(cup,i,g));
      assert.equal(cup.rounds[i].result.seconds,Math.ceil(g.elapsed));
    }
    assert.equal(nextRound(cup),3);
    assert.ok(standings(cup).every(r=>r.points>=3 && r.points<=15));
    assert.ok(saveCup(cup));
    assert.equal(loadCup(),null);
  });
});
