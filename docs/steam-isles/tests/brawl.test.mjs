import test from 'node:test';
import assert from 'node:assert/strict';
import {match,step,play,teamStats,ready,clearHull} from '../bay/match.js';
import {sides,models,isles} from '../bay/expedition.js';
import {assignment,nextView,brawlDuration} from '../bay/brawl.js';
import {deadline,passable,captureSeconds} from '../bay/tides.js';

function ticks(g,count,cmd={}) {
  for(let i=0;i<count;i++) play(g,cmd);
}
function opening(team='duck') {
  const g=match(team,123,'brawl');
  ticks(g,ready/step);
  for (const u of g.units) u.think=999;
  return g;
}
function hit(g,owner,target) {
  g.orbs.push({owner,team:g.units[owner].team,x:target.x,z:target.z,dx:1,dz:0});
}
function knockOut(g,team) {
  for (const u of g.units) if (u.team===team) u.hp=0;
}

test('four compass formations, 12 real vehicles and 4 separate patrols for each model',()=>{
  assert.deepEqual(sides,['duck','bear','rabbit','squirrel']);
  for (const [i,team] of sides.entries()) for (const model of Object.keys(models)) {
    const g=match(team,12,'brawl','bay',model);
    assert.equal(g.mapId,'isles');
    assert.equal(g.active,3*i);
    assert.equal(g.units.length,12);
    assert.equal(g.forts.length,4);
    assert.deepEqual(g.bases.map(b=>[b.x,b.z]),[[24,0],[-24,0],[0,24],[0,-24]]);
    for (const u of g.units) {
      assert.ok(clearHull(u.x,u.z,u.yaw,g.solids,isles.bounds));
      assert.equal(u.model,u.id%3?'standard':model);
      assert.ok(u.x*Math.cos(u.yaw)+u.z*Math.sin(u.yaw)<-14);
      assert.equal(teamStats(g,u.team).alive,3);
    }
    const castles=structuredClone(g.forts);
    ticks(g,ready/step);
    assert.deepEqual(g.forts,castles);
    ticks(g,20);
    for(const [j,f] of g.forts.entries()) {
      assert.notEqual(f[f.axis],castles[j][f.axis]);
      assert.equal(f.hp,960);
    }
  }
});

test('each captain independently chooses visible enemies, with friendly immunity for all four forts',()=>{
  for(const [i,team] of sides.entries()){
    const g=opening(team),u=g.units[g.active],friendly=g.forts[i];
    for(const [j,target] of g.forts.entries()){
      hit(g,u.id,target);
      play(g);
      assert.equal(target.hp,target.maxHp-(i===j?0:10));
    }
    assert.equal(u.siege,30);
    assert.equal(friendly.hp,960);
    for (const [j,side] of sides.entries()) if (team!==side) {
      const rival=g.units[j*3];
      const {x,z}=rival;
      Object.assign(rival,{x:u.x*.77,z:u.z*.77});
      assert.equal(assignment(g,u).target,rival);
      Object.assign(rival,{x,z});
    }
  }
});

test('a lost castle cancels just its own pending returns, surviving teams keep repairing and reviving',()=>{
  const g=opening('rabbit');
  for (const u of g.units) if (u.id%3===0) u.hp=0;
  play(g);
  assert.ok(g.units.every(u=>u.hp || u.respawn===4));
  ticks(g,239);
  g.forts[2].hp=10;
  hit(g,9,g.forts[2]);
  play(g);
  assert.equal(g.bases[2].online,false);
  assert.equal(g.units[6].respawn,0);
  assert.equal(g.units[6].hp,0);
  assert.equal(g.active,7);
  assert.equal(g.winner,null);
  const squirrel=g.units[9];
  for(const id of [0,3,9]){
    const u=g.units[id],base=g.bases[id/3];
    assert.equal(u.returns,1);
    assert.equal(u.shield,2);
    assert.equal(u.yaw,base.yaw);
    assert.ok(Math.hypot(u.x-base.x,u.z-base.z)<.01);
  }
  squirrel.hp=50;
  squirrel.think=99;
  ticks(g,76);
  assert.equal(squirrel.hp,55);
  assert.ok(!g.bases[2].out);
});

test('no false winner while a team has zero cars but a working castle, simultaneous loss is a draw',()=>{
  const g=opening('squirrel');
  for(const side of sides) knockOut(g,side);
  play(g);
  assert.equal(g.winner,null);
  assert.ok(g.bases.every(b=>!b.out));
  for(const fort of g.forts) fort.hp=0;
  play(g);
  assert.equal(g.winner,'draw');
  assert.ok(g.bases.every(b=>b.out===g.ticks));
});

test('eliminated player can watch and switch without controlling survivors, last living team wins',()=>{
  const g=opening('squirrel');
  play(g,{order:1});
  assert.ok(g.focus);
  g.forts[3].hp=0;
  knockOut(g,'squirrel');
  play(g);
  assert.ok(g.spectating);
  assert.equal(g.focus,null);
  const previous=g.follow;
  nextView(g);
  assert.notEqual(previous,g.follow);
  const watched=g.units[g.follow],x=watched.x;
  ticks(g,80,{throttle:1,order:1,forward:true,echo:true});
  assert.equal(watched.x,x);
  assert.equal(g.shots,0);
  assert.equal(g.order,'auto');
  assert.equal(g.winner,null);
  for (const side of ['duck','bear']) {
    g.forts[sides.indexOf(side)].hp=0;
    knockOut(g,side);
  }
  play(g);
  assert.equal(g.winner,'rabbit');
  const t=g.time;
  ticks(g,100);
  assert.equal(g.time,t);
});

test('orders affect only two allies and refocus on the next live castle',()=>{
  const g=opening('rabbit');
  play(g,{order:1});
  assert.deepEqual(g.units.filter(u=>u.task==='attack').map(u=>u.id),[7,8]);
  const target=g.focus;
  assert.notEqual(target.team,'rabbit');
  assert.ok(g.units.slice(7,9).every(u=>assignment(g,u).goal===target));
  target.hp=0;
  play(g);
  assert.notEqual(g.focus,target);
  play(g,{order:1});
  assert.deepEqual(g.units.filter(u=>u.task==='defend').map(u=>u.id),[7,8]);
});

test('no revivals on the final tick, ties resolve by surviving teams’ beacon time without global damage',()=>{
  const g=opening();
  knockOut(g,'rabbit');
  g.units[0].hp=0;
  g.units[0].respawn=step;
  g.ticks=(ready+brawlDuration)/step-1;
  play(g,{order:1});
  assert.ok(g.finale);
  assert.equal(g.active,1);
  assert.equal(g.order,'chase');
  assert.equal(g.units[0].hp,0);
  assert.ok(g.bases.every(b=>!b.online));
  assert.ok(g.bases[2].out);
  assert.deepEqual(g.solids,g.cover);
  for(const u of g.units) {u.think=99;u.hp=u.hp?2:0;}
  g.units[9].hp=3;
  g.beacon.scores.squirrel=5;
  g.beacon.scores.rabbit=10;
  g.ticks=(ready+deadline)/step-1;
  play(g);
  assert.equal(g.winner,'squirrel');
  assert.equal(g.reason,'control');
  assert.equal(g.units[9].hp,3);
});

test('all four teams use independent echoes and real AI captains drive against one another',()=>{
  const g=match('duck',123,'brawl');
  const casts=new Set(), teams=new Set();
  let simultaneous=0;
  g.emit=(name,u)=>{
    if(name==='echo') casts.add(u.team);
    if(name==='shoot' && !u.echo) teams.add(u.team);
  };
  for(let i=0;i<1300;i++){
    play(g,{forward:true,echo:i===370});
    simultaneous=Math.max(simultaneous,Number(!!g.echo)+g.botTapes.filter(t=>t.echo).length);
  }
  assert.deepEqual(casts,new Set(sides));
  assert.deepEqual(teams,new Set(sides));
  assert.equal(simultaneous,4);
  assert.equal(g.units.length,12);
  assert.ok(g.units.slice(3).some(u=>u.siege>0));
});

test('seeded full brawl stays inside shorelines and resolves by elimination or beacon control',()=>{
  const g=match('rabbit',125,'brawl','isles','heavy');
  const opponents=new Set();
  let prior=0;
  g.emit=(event,u)=>{
    if(event==='impact' && u.team!==g.team && g.units[g.active].siege===prior) opponents.add(u.team);
  };
  for(let j=0;j<26500 && !g.winner;j++) {
    prior=g.units[g.active].siege;
    play(g,{throttle:j%360<230?1:-1,turn:j%450<180?.85:0,forward:j%350<180,dash:j%180===0,echo:j%800===0});
    for(const u of g.units) if(u.hp) {
      assert.ok(clearHull(u.x,u.z,u.yaw,g.solids,g.bounds));
      assert.ok(passable(u.x,u.z,g.tide.deep));
    }
  }
  assert.ok(opponents.size>=2);
  assert.ok(sides.includes(g.winner));
  assert.ok(!g.bases.find(b=>b.team===g.winner).out);
  if (g.reason==='eliminated') assert.deepEqual(g.bases.filter(b=>!b.out).map(b=>b.team),[g.winner]);
  else if (g.reason==='beacon') assert.equal(g.beacon.scores[g.winner],captureSeconds);
  else assert.equal(g.elapsed,deadline);
});
