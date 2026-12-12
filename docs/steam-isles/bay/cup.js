import { islands, models, sides } from './expedition.js?v=0.13.0';
import { ready, step } from './match.js?v=0.13.0';
import { beaconOpens, captureSeconds, deadline } from './tides.js?v=0.13.0';

const points=[5,3,2,1];
const startTick=Math.round(ready/step), lastTick=Math.round((ready+deadline)/step);
const firstCredit=Math.round((ready+beaconOpens)/step);
const known=(list,id)=>typeof id==='string' && Object.hasOwn(list,id);
const roundSeed=(seed,i)=>(seed+Math.imul(i,0x9e3779b9))>>>0;

export function createCup(team,mapId,model,rule,seed) {
  if (!sides.includes(team) || !known(islands,mapId) || !known(models,model) ||
      !['chase','classic'].includes(rule) || !Number.isInteger(seed) || seed<0 || seed>0xffffffff) return null;
  const other=mapId==='isles' ? 'ferry' : 'isles';
  const rounds=[mapId,other,mapId].map((mapId,i)=>({mapId,seed:roundSeed(seed,i),model,result:null}));
  return {team,rule,seed,rounds};
}

export function nextRound(cup) {
  const i=cup.rounds.findIndex(r=>!r.result);
  return i===-1 ? cup.rounds.length : i;
}

// Competition ranking: two tied runners-up both receive 3, then fourth gets 1.
// The stable order of badges is for presentation only, never a tie-breaker.
function rank(rows,compare) {
  rows.sort(compare);
  for (const [i,row] of rows.entries()) {
    row.rank=i && !compare(rows[i-1],row) ? rows[i-1].rank : i+1;
  }
  return rows;
}

export function standings(cup) {
  const totals=sides.map(team=>({team,points:0}));
  for (const {result} of cup.rounds) if (result) {
    for (const row of result.rows) totals.find(t=>t.team===row.team).points+=row.points;
  }
  return rank(totals,(a,b)=>b.points-a.points);
}

// An eliminated team's beacon time never breaks a tie or outranks a survivor.
function compare(a,b) {
  if (a.out && b.out) return b.out-a.out;
  if (a.out || b.out) return a.out-b.out;
  return b.score-a.score;
}

// Reconstruct the podium from the four original scores and elimination ticks,
// both on settlement and on reload. Never trust saved points, ranks or winners.
function scorecard(ticks,entries,rule) {
  if (!Number.isInteger(ticks) || ticks<=startTick || ticks>lastTick ||
      !Array.isArray(entries) || entries.length!==sides.length) return null;
  const rows=[];
  for (const team of sides) {
    const entry=entries.find(r=>r?.team===team);
    if (!entry) return null;
    const {out,score}=entry;
    if (!Number.isInteger(out) || (out!==0 && (out<=startTick || out>ticks))) return null;
    if (!Number.isFinite(score) || score<0 || score>captureSeconds || (out && score===captureSeconds)) return null;
    const units=score*(rule==='chase'?4:1)/step;
    // An eliminated team receives no credit on its last frame.
    const activeTicks=Math.max(0,(out || ticks+1)-firstCredit);
    if (Math.abs(units-Math.round(units))>1e-7 || score>activeTicks*step+1e-8) return null;
    rows.push({team,out,score});
  }
  // At most one team can claim the beacon on any fixed simulation tick.
  if (rows.reduce((t,r)=>t+r.score,0)>Math.max(0,ticks+1-firstCredit)*step+1e-8) return null;
  rank(rows,compare);
  for (const row of rows) row.points=points[row.rank-1];
  const winner=rows[1].rank===1 ? 'draw' : rows[0].team;
  let reason;
  if (rows[1].out) {
    // Elimination is settled before any lighthouse credit on the last tick.
    if (rows[1].out!==ticks || rows[0].score===captureSeconds) return null;
    reason=rows[0].out ? 'draw' : 'eliminated';
  } else if (rows[0].score===captureSeconds && winner!=='draw') reason='beacon';
  else if (ticks===lastTick && rows[0].score<captureSeconds) reason='control';
  else return null;
  return {ticks,seconds:Math.ceil((ticks-startTick)*step),winner,reason,rows};
}

export function recordRound(cup,index,g) {
  const round=cup?.rounds?.[index];
  if (!round || index!==nextRound(cup) || !g?.winner || g.mode!=='brawl' || g.offset ||
      g.team!==cup.team || g.mapId!==round.mapId || g.model!==round.model || g.seed!==round.seed ||
      g.beacon?.chase!==(cup.rule==='chase') || !g.beacon.scores || !Array.isArray(g.bases) ||
      g.bases.some(b=>!b)) return false;
  const entries=g.bases.map(b=>({team:b.team,out:b.out??0,score:g.beacon.scores[b.team]}));
  const result=scorecard(g.ticks,entries,cup.rule);
  if (!result || result.winner!==g.winner || result.reason!==g.reason) return false;
  round.result=result;
  return true;
}

const key='steam-isles.cup.v1';
const same=(actual,expected)=>Object.entries(expected).every(([k,value])=>actual[k]===value);

// Only a prefix of the schedule can be complete. Rebuild a clean copy so
// unknown fields never reach the game or its menus, even from older saves.
function restore(data) {
  if (!Array.isArray(data?.rounds) || data.rounds.length!==3) return null;
  const first=data.rounds[0];
  const cup=createCup(data.team,first?.mapId,first?.model,data.rule,data.seed);
  if (!cup) return null;
  for (const [i,round] of cup.rounds.entries()) {
    const saved=data.rounds[i];
    if (!saved || saved.seed!==round.seed || saved.mapId!==round.mapId || !known(models,saved.model)) return null;
    round.model=saved.model;
    const r=saved.result;
    if (r===null) continue;
    if (!r || i!==nextRound(cup)) return null;
    const checked=scorecard(r.ticks,r.rows,cup.rule);
    if (!checked || checked.winner!==r.winner || checked.reason!==r.reason || checked.seconds!==r.seconds ||
        !checked.rows.every((row,j)=>same(r.rows[j],row))) return null;
    round.result=checked;
  }
  return cup;
}

// Storage can be blocked or full. Keep a detached copy including a failed
// deletion, otherwise returning to the menu can resurrect a discarded cup.
let memory=null, pending=false;
function persist(raw) {
  memory=raw;
  try {
    if (raw===null) localStorage.removeItem(key);
    else localStorage.setItem(key,raw);
    pending=false;
  } catch { pending=true; }
  return !pending;
}

export function clearCup() {
  return persist(null);
}

export function saveCup(cup) {
  const clean=restore(cup);
  if (!clean) return false;
  return nextRound(clean)===3 ? clearCup() : persist(JSON.stringify(clean));
}

export function loadCup() {
  if (!pending) {
    try { memory=localStorage.getItem(key); } catch {}
  }
  try {
    const cup=restore(JSON.parse(memory));
    return cup && nextRound(cup)<3 ? cup : null;
  } catch { return null; }
}
