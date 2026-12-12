import assert from 'node:assert/strict';
import test from 'node:test';
import {match,play,ready,step,clearHull} from '../bay/match.js';
import {river,tideAt,bankMargin,passable,surface,deckHeight,beaconOpens,captureSeconds,
  beaconRadius,claim,deadline,convergenceStart,landfall} from '../bay/tides.js';
import {sides} from '../bay/expedition.js';

const dist=(a,b={x:0,z:0})=>Math.hypot(a.x-b.x,a.z-b.z);
const ticks=(g,n,cmd={})=>{for(let i=0;i<n;i++) play(g,cmd);};
function quiet(at=0,team='duck') {
  const g=match(team,123,'brawl');
  g.ticks=(ready+at)/step;
  for(const u of g.units) u.think=600;
  return g;
}

test('tide warnings, deep water and reopening follow the game clock, with a permanent low tide for overtime',()=>{
  assert.equal(tideAt(0).changes,30);
  assert.equal(tideAt(26).phase,'rising');
  assert.equal(tideAt(26).changes,4);
  assert.equal(tideAt(30).deep,0);
  assert.ok(tideAt(31).deep>0);
  assert.equal(tideAt(45).deep,1.85);
  assert.equal(tideAt(57).phase,'falling');
  assert.equal(tideAt(60).deep,0);
  assert.deepEqual(tideAt(43),tideAt(118));
  assert.equal(tideAt(345).deep,0);
  assert.equal(tideAt(345).changes,0);
  const g=match('duck',1,'brawl');
  ticks(g,120);
  assert.equal(g.elapsed,0);
  assert.equal(g.tide.changes,30);
});

test('all bridge decks stay dry, permit a vehicle at high tide, and line up with four spawns',()=>{
  for(const team of sides) {
    const g=quiet(36,team),p=g.units[g.active];
    let frames=0;
    // The new shore starts 5.5 units further back. Test ordinary driving
    // without a speed pickup shortening the time spent over the planks.
    g.packs=[];
    for(let i=0;i<155;i++){
      play(g,{throttle:1});
      if(surface(p.x,p.z)==='bridge') frames++;
      assert.ok(passable(p.x,p.z,g.tide.deep,bankMargin(g.tide.deep)));
    }
    assert.ok(frames>50);
    assert.ok(dist(p)<6);
    assert.ok(clearHull(p.x,p.z,p.yaw,g.solids,g.bounds));
  }
  assert.equal(deckHeight(0,river.radius),.16);
  assert.equal(deckHeight(4,9.5),0);
});

test('low-tide shortcut slows real travel by 40%, high tide blocks dashes but allows pivot and retreat',()=>{
  const g=quiet(),p=g.units[0];
  const diagonal=r=>({x:r/Math.SQRT2,z:r/Math.SQRT2,yaw:Math.PI*1.25});
  Object.assign(p,diagonal(12),{speed:6.4});
  ticks(g,30,{throttle:1});
  assert.ok(Math.abs(dist(p)-(12-6.4*.6*.5))<.001);
  ticks(g,45,{throttle:1});
  assert.ok(dist(p)<7.7);
  const h=quiet(38),v=h.units[0];
  Object.assign(v,diagonal(14));
  const yaw=v.yaw;
  ticks(h,84,{throttle:1,dash:true});
  assert.ok(dist(v)>=river.radius+h.tide.deep);
  assert.equal(v.yaw,yaw);
  ticks(h,4,{turn:1});
  const bearing=v.yaw;
  ticks(h,50,{throttle:-1});
  assert.ok(bearing>yaw && v.yaw===bearing);
  assert.ok(dist(v)>14);
});

test('a rising bank carries stationary cars to their own shores, neither turning nor leaving them stuck',()=>{
  for(const side of [-1,1]){
    const g=quiet(29),p=g.units[0];
    p.x=p.z=(river.radius+side*.25)/Math.SQRT2;
    const heading=p.yaw;
    for(let i=0;i<420;i++){
      const prior={...p};
      play(g);
      assert.ok(dist(p,prior)<.035);
      assert.ok(passable(p.x,p.z,g.tide.deep,bankMargin(g.tide.deep)));
      assert.equal(p.yaw,heading);
    }
    assert.ok((dist(p)-river.radius)*side>=g.tide.deep);
    const atBank=dist(p);
    ticks(g,22,{throttle:-side});
    assert.ok((dist(p)-atBank)*side>.35);
  }
});

test('all surviving castles centre, cross and turn clear of the decks without moving camps or reviving destroyed castles',()=>{
  const g=quiet(convergenceStart-1);
  const pads=g.bases.map(b=>[b.x,b.z]);
  const onDeck=new Set();
  for(let i=0;i<(landfall-convergenceStart+2)/step;i++){
    const previous=structuredClone(g.forts);
    play(g);
    for(const [index,f] of g.forts.entries()){
      assert.ok(dist(f,previous[index])<.031);
      assert.ok(passable(f.x,f.z,g.tide.deep));
      if(surface(f.x,f.z)==='bridge') onDeck.add(f.team);
      for(const r of g.solids) if(r!==f) assert.ok(dist(f,r)>f.r+r.r);
    }
  }
  assert.deepEqual(onDeck,new Set(sides));
  assert.deepEqual(g.bases.map(b=>[b.x,b.z]),pads);
  for(const f of g.forts){
    assert.ok(dist(f)<7);
    assert.ok(Math.min(Math.abs(f.x),Math.abs(f.z))>river.deck);
  }
  const lost=quiet(convergenceStart);
  lost.forts[0].hp=0;
  const parked={...lost.forts[0]};
  ticks(lost,2000);
  assert.deepEqual(lost.forts[0],parked);
});

test('beacon credits only one team per tick, freezes for rivals or empty zone, and ignores all echoes',()=>{
  const g=quiet();
  g.beacon.open=true;
  const score=()=>claim(g,step,beaconOpens);
  g.echo={x:4,z:0,team:'bear'};
  score();
  assert.equal(g.beacon.team,null);
  Object.assign(g.units[0],{x:beaconRadius,z:0});
  Object.assign(g.units[1],{x:0,z:5});
  score();
  assert.equal(g.beacon.scores.duck,step);
  Object.assign(g.units[3],{x:-5,z:0});
  score();
  assert.ok(g.beacon.contested && !g.beacon.team);
  assert.equal(g.beacon.scores.duck,step);
  g.units[0].hp=g.units[1].hp=0;
  score();
  assert.equal(g.beacon.team,'bear');
  assert.equal(g.beacon.scores.bear,step);
  assert.equal(g.beacon.scores.duck,step);
  g.units[3].hp=0;
  score();
  assert.equal(g.beacon.team,null);
  assert.ok(!g.beacon.contested);
});

test('the first team to accumulate 12 seconds wins even with all enemy castles alive',()=>{
  for(const team of sides) {
    const g=quiet(beaconOpens-1,team),p=g.units[g.active];
    Object.assign(p,{x:4,z:0});
    ticks(g,59);
    assert.equal(g.beacon.open,false);
    play(g);
    assert.ok(g.beacon.open);
    for(const u of g.units) {u.think=100;u.gas=0;}
    ticks(g,captureSeconds/step-2);
    assert.equal(g.winner,null);
    play(g);
    assert.equal(g.winner,team);
    assert.equal(g.reason,'beacon');
    assert.ok(g.forts.every(f=>f.hp));
    const t=g.time;play(g);
    assert.equal(g.time,t);
  }
});

test('final simultaneous hit precedes tower credit and equal times at the deadline draw',()=>{
  const g=quiet(deadline-1);
  g.ticks=(deadline+ready)/step-1;
  g.beacon.scores.duck=g.beacon.scores.rabbit=captureSeconds-step;
  const p=g.units[0];
  Object.assign(p,{x:4,z:0,hp:10});
  g.orbs.push({owner:3,team:'bear',x:p.x,z:p.z,dx:1,dz:0});
  play(g);
  assert.equal(p.hp,0);
  assert.equal(g.winner,'draw');
  assert.equal(g.reason,'control');
  assert.equal(g.beacon.scores.duck,g.beacon.scores.rabbit);
});

test('the three legacy modes have no river, capture clock or late castle migration',()=>{
  for(const mode of ['castle','relay','survival']){
    const g=match('bear',3,mode,'snow');
    ticks(g,400);
    assert.ok(!g.beacon && !g.tide && !g.converging);
    assert.equal(g.mapId,'snow');
  }
});
