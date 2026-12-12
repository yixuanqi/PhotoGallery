// Optional headless comparison. Run from steam-isles:
// node tests/balance.mjs [seeds=48] [firstSeed=1] [moduleDir=bay] [model=standard|all] [chase|score|classic]
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const [count='48',first='1',dir='bay',model='standard',rule='chase'] = process.argv.slice(2);
const rounds=Number(count), start=Number(first);
const load = name=>import(pathToFileURL(resolve(dir,name+'.js')));
const {sides,models}=await load('expedition');
const {match,play,ready,step}=await load('match');
const {deadline}=await load('tides');
assert.ok(Number.isSafeInteger(rounds) && rounds>0);
assert.ok(Number.isSafeInteger(start) && start>=0 && start+rounds<=2**32);
assert.ok(model==='all' || Object.hasOwn(models,model));
assert.ok(['chase','score','classic'].includes(rule));

function battle({seed,type}) {
  const g=match(sides[0],seed,'brawl','isles',type,rule);
  // Redirect input to a spectator outside the roster. Keep it alive to avoid
  // handoffs. Every real driver now gets bot steering, including beacon duty.
  g.botTapes.unshift({id:g.active,tape:[],replay:[],echo:null,echoCooldown:0});
  g.active=-1;
  g.units[-1]={id:-1,team:g.team,x:0,z:0,yaw:0,speed:0,hp:1};
  const limit=Math.ceil((deadline+ready)/step)+1;
  let disputed=0, paused=0;
  while (!g.winner && g.ticks<limit) {
    play(g);
    if (g.beacon.contested) {
      disputed+=step;
      if (!g.beacon.scorer) paused+=step;
    }
  }
  assert.ok(g.winner,'Match failed to settle for seed '+seed);
  assert.ok(!g.shots && !g.dashes && g.active===-1);
  const teams=sides.map(team=>{
    const roster=g.units.filter(u=>u.team===team);
    const total=key=>roster.reduce((n,u)=>n+u[key],0);
    return {wins:Number(g.winner===team),control:g.beacon.scores[team],light:g.beacon.lightScores?.[team]||0,
      outs:total('points'),siege:total('siege'),casts:total('casts'),echo:total('echoDamage')};
  });
  return {seed,type,winner:g.winner,reason:g.reason,seconds:g.elapsed,disputed,paused,teams};
}

if (!isMainThread) {
  parentPort.postMessage(workerData.map(battle));
} else {
  const n=Math.min(rounds,4,Math.max(1,availableParallelism()-1));
  const groups=Array.from({length:n},()=>[]);
  const types=model==='all' ? Object.keys(models) : [model];
  for (let i=0;i<rounds;i++) for(const type of types) groups[i%n].push({seed:start+i,type});
  const jobs=groups.map(workerData=>new Promise((done,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData,argv:process.argv.slice(2)});
    worker.once('message',done);
    worker.once('error',fail);
    worker.once('exit',code=>{if(code) fail(new Error('Worker exited '+code));});
  }));
  const games=(await Promise.all(jobs)).flat().sort((a,b)=>a.seed-b.seed);
  const mean=(f,list=games)=>Number((list.reduce((n,g)=>n+f(g),0)/list.length).toFixed(2));
  const byTeam=sides.map((team,i)=>{
    const wins=games.reduce((n,g)=>n+g.teams[i].wins,0);
    const stats={team,wins,winPct:mean(g=>100*g.teams[i].wins)};
    for (const key of ['control','light','outs','siege','casts','echo']) stats[key]=mean(g=>g.teams[i][key]);
    return stats;
  });
  const reasons={};
  for (const game of games) reasons[game.reason]=(reasons[game.reason]||0)+1;
  console.log({dir,model,rule,rounds:games.length,firstSeed:start,meanSeconds:mean(g=>g.seconds),
    disputed:mean(g=>g.disputed),paused:mean(g=>g.paused),
    draws:games.filter(g=>g.winner==='draw').length,reasons});
  if (types.length>1) for (const type of types) {
    const group=games.filter(g=>g.type===type);
    console.log(type,'mean seconds',mean(g=>g.seconds,group),'beacon wins',group.filter(g=>g.reason==='beacon').length);
  }
  console.table(byTeam);
}
