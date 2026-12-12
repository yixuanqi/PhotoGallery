// Optional headless comparison. Run from steam-isles:
// node tests/balance.mjs [seeds=48] [firstSeed=1] [moduleDir=bay] [model=standard|all] [chase|score|classic] [isles|ferry] [--details]
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const [count='48',first='1',dir='bay',model='standard',rule='chase',map='isles'] = process.argv.slice(2);
const rounds=Number(count), start=Number(first);
const load = name=>import(pathToFileURL(resolve(dir,name+'.js')));
const {sides,models}=await load('expedition');
const {match,play,ready,step}=await load('match');
const {deadline,river}=await load('tides');
// Keep old snapshots without ferry.js usable as control groups.
const crossing=map==='ferry' ? await load('ferry') : null;
assert.ok(Number.isSafeInteger(rounds) && rounds>0);
assert.ok(Number.isSafeInteger(start) && start>=0 && start+rounds<=2**32);
assert.ok(model==='all' || Object.hasOwn(models,model));
assert.ok(['chase','score','classic'].includes(rule));
assert.ok(['isles','ferry'].includes(map));

// Store the last bank reached as a signed bridge ID. A u-turn, departure
// through the shallows or a respawn cannot complete a bank-to-bank trip.
function traffic(g) {
  const trips=[0,0,0,0,0,0,0,0];
  const bank=new Int8Array(g.units.length), priorDeck=new Int8Array(g.units.length).fill(-1);
  const stats={firstHit:null,firstCollapse:null,trips,waterFrames:0};
  g.emit=event=>{
    if (event==='hit' || event==='impact') stats.firstHit??=g.elapsed;
    if (event==='collapse') stats.firstCollapse??=g.elapsed;
  };
  function sample() {
    let wet=false;
    for (const {id,x,z,hp} of g.units) {
      if (!hp) {
        bank[id]=0;
        priorDeck[id]=-1;
        continue;
      }
      const a=Math.abs(x), b=Math.abs(z);
      let side=0;
      if (crossing) {
        const {ferry,clearance,ferryPassable,ferryLane,toLocal}=crossing;
        // Only cars already on a held deck have permission to exit.
        const permit=g.ferry.held.includes(priorDeck[id]) ? priorDeck[id] : -1;
        if (!ferryPassable(g.ferry,x,z,clearance,permit)) wet=true;
        priorDeck[id]=-1;
        const lane=ferryLane(x,z);
        const {u,v}=toLocal(lane,x,z);
        if (Math.abs(u-ferry.center)<=ferry.width) {
          if (Math.abs(v)<ferry.half+clearance) {
            priorDeck[id]=lane.id;
            continue;
          }
          side=(5+lane.id)*Math.sign(v);
        }
      }
      if (Math.min(a,b)<=river.deck) {
        const delta=Math.max(a,b)-river.radius;
        if (Math.abs(delta)<river.half) continue;
        side=(a>b ? (x>0?1:3) : (z>0?2:4))*Math.sign(delta);
      }
      if (side && bank[id]===-side) trips[Math.abs(side)-1]++;
      bank[id]=side;
    }
    if (wet) stats.waterFrames++;
  }
  return {stats,sample};
}

function battle({seed,type}) {
  const g=match(sides[0],seed,'brawl',map,type,rule);
  assert.equal(!!g.ferry,map==='ferry','Map unavailable in '+dir);
  const {stats,sample}=traffic(g);
  // Redirect input to a spectator outside the roster. Keep it alive to avoid
  // handoffs. Every real driver now gets bot steering, including beacon duty.
  g.botTapes.unshift({id:g.active,tape:[],replay:[],echo:null,echoCooldown:0});
  g.active=-1;
  g.units[-1]={id:-1,team:g.team,x:0,z:0,yaw:0,speed:0,hp:1};
  const limit=Math.ceil((deadline+ready)/step)+1;
  let disputed=0, paused=0;
  while (!g.winner && g.ticks<limit) {
    play(g);
    sample();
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
  return {seed,type,winner:g.winner,reason:g.reason,seconds:g.elapsed,disputed,paused,teams,...stats};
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
  console.log({dir,map,model,rule,rounds:games.length,firstSeed:start,meanSeconds:mean(g=>g.seconds),
    disputed:mean(g=>g.disputed),paused:mean(g=>g.paused),
    draws:games.filter(g=>g.winner==='draw').length,reasons});
  function timing(key) {
    const observed=games.filter(g=>g[key]!==null);
    return {meanSeconds:observed.length ? mean(g=>g[key],observed) : null,missing:games.length-observed.length};
  }
  const labels=['E','S','W','N','NE','SE','SW','NW'];
  const counts=(from,to)=>Object.fromEntries(labels.slice(from,to).map((label,i)=>
    [label,games.reduce((sum,g)=>sum+g.trips[from+i],0)]));
  console.log({firstHit:timing('firstHit'),firstCollapse:timing('firstCollapse'),
    mainTrips:counts(0,4),ferryTrips:counts(4,8),
    waterFrames:games.reduce((sum,g)=>sum+g.waterFrames,0)});
  if (process.argv.includes('--details')) {
    const stamp=t=>t===null ? 'none' : t.toFixed(2);
    console.table(games.map(g=>({seed:g.seed,type:g.type,firstHit:stamp(g.firstHit),firstCollapse:stamp(g.firstCollapse),
      ...Object.fromEntries(labels.map((label,i)=>[label,g.trips[i]])),waterFrames:g.waterFrames})));
  }
  if (types.length>1) for (const type of types) {
    const group=games.filter(g=>g.type===type);
    console.log(type,'mean seconds',mean(g=>g.seconds,group),'beacon wins',group.filter(g=>g.reason==='beacon').length);
  }
  console.table(byTeam);
}
