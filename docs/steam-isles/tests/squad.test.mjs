import test from 'node:test';
import assert from 'node:assert/strict';
import { match, play, ready, step } from '../bay/match.js';
import { assignment } from '../bay/brawl.js';
import { patrol } from '../bay/siege.js';
import { sides } from '../bay/expedition.js';
import { command } from '../bay/tactics.js';
import { beaconOpens, beaconRadius } from '../bay/tides.js';
import { planCrew } from '../bay/crew-plan.js';
import { flankGoal } from '../bay/routes.js';
import { ferryLane, toLocal, ferry } from '../bay/ferry.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function game(map='isles',rule='chase') {
  const g=match('duck',7,'brawl',map,'standard',rule);
  g.packs=[];
  return g;
}
const bears=g=>g.units.slice(3,6);
const deploy=g=>bears(g).map(u=>assignment(g,u));

test('one squad shares a castle objective, with a short pass, a wide loop and a guard',()=>{
  const g=game();
  const jobs=deploy(g), squad=bears(g), p=g.squads.bear;
  assert.deepEqual(squad.map(u=>u.role).sort(),['flank','guard','lead']);
  assert.ok(p.focus && p.focus.team!=='bear');
  const lead=jobs[squad.findIndex(u=>u.role==='lead')].goal;
  const flank=jobs[squad.findIndex(u=>u.role==='flank')].goal;
  assert.ok(distance(lead,flank)>7);
  assert.ok(Math.hypot(flank.x,flank.z)>Math.hypot(lead.x,lead.z));
  assert.ok(distance(jobs[squad.indexOf(p.guard)].goal,g.forts[1])<13);
  // Changing the target doesn't require the next scheduled decision.
  const first=p.focus;
  first.hp=0;
  deploy(g);
  assert.ok(g.squads.bear.focus && g.squads.bear.focus!==first);
});

test('two intruders trigger coordinated relief with separate defensive posts and one shared mark',()=>{
  const g=game();
  Object.assign(g.units[0],{x:-19,z:-3,hp:10});
  Object.assign(g.units[1],{x:-18,z:0});
  const squad=bears(g), jobs=deploy(g);
  const guards=squad.flatMap((u,i)=>u.role==='guard' ? [jobs[i]] : []);
  assert.equal(guards.length,2);
  assert.ok(distance(guards[0].goal,guards[1].goal)>6);
  assert.equal(guards[0].target,g.units[0]);
  assert.equal(guards[1].target,g.units[0]);
  g.units[0].hp=0;
  deploy(g);
  assert.equal(g.squads.bear.threat,g.units[1]);
  assert.equal(squad.filter(u=>u.role==='guard').length,1);
});

test('a damaged bot breaks off, stays quiet through actual repairs, then rejoins',()=>{
  const g=game(), u=g.units[3];
  u.hp=20;
  Object.assign(u,{x:-28,z:0});
  for (const v of g.units) if (v!==u) v.think=999;
  const job=assignment(g,u);
  assert.equal(u.role,'recover');
  assert.equal(job.target,null);
  assert.equal(distance(job.goal,g.bases[1]),0);
  let repaired=false;
  g.emit=(name,v)=>{if(name==='repair' && v===u) repaired=true;};
  for (let i=0;i<(ready+7)/step;i++) play(g);
  assert.ok(repaired && u.hp>=85);
  assert.notEqual(u.role,'recover');
  u.hp=5;
  g.forts[1].hp=0;
  g.bases[1].online=false;
  assignment(g,u);
  assert.notEqual(u.role,'recover');
});

test('one eligible teammate seeks a useful drop and gives it up when collected or superseded',()=>{
  const g=game();
  const first={x:-17,z:5,kind:'power',id:1}, shield={x:-17,z:-5,kind:'shield',id:2};
  g.packs=[first,shield];
  for (const u of bears(g)) u.buff={kind:'speed',left:2};
  deploy(g);
  assert.equal(g.squads.bear.pack,shield);
  assert.equal(bears(g).filter(u=>u.role==='supply').length,1);
  g.forts[1].ward=3;
  deploy(g);
  assert.ok(!bears(g).some(u=>u.role==='supply'));
  g.elapsed+=.5;
  g.units[3].buff=null;
  deploy(g);
  assert.equal(g.squads.bear.pack,first);
  assert.equal(g.units[3].role,'supply');
  g.packs.length=0;
  assignment(g,g.units[4]);
  assert.ok(!bears(g).some(u=>u.role==='supply'));
});

test('a human gets first refusal and can override pickups with E and the echo objective',()=>{
  const g=game(), driver=g.units[g.active], ally=g.units[1];
  g.packs=[{x:17,z:5,kind:'power',id:0}];
  for (const u of g.units.slice(1,3)) assignment(g,u);
  assert.ok(!g.squads.duck.pack);
  g.elapsed=6;
  g.echo={...g.forts[2]};
  command(g,1);
  g.focus=g.forts[2];
  for (const u of [ally,g.units[2]]) {
    assert.equal(assignment(g,u).goal,g.focus);
    assert.equal(u.role,'attack');
  }
  assert.equal(driver.task,'auto');
  command(g,1);
  for (const u of [ally,g.units[2]]) {
    assert.ok(assignment(g,u).goal.patrol);
    assert.equal(u.role,'defend');
  }
});

test('both ferry directions line up in separate right-hand lanes before entering',()=>{
  for (const pair of [0,1]) {
    const g=game('ferry');
    g.ferry.pair=pair;
    const traffic=new Map();
    for (const u of g.units) {
      const goal=flankGoal(g,u);
      if (!goal) continue;
      const lane=ferryLane(goal.x,goal.z);
      const {u:offset,v}=toLocal(lane,goal.x,goal.z);
      assert.ok(Math.abs(v)<ferry.span && lane.id%2===pair);
      if (traffic.has(lane.id)) assert.ok(Math.abs(traffic.get(lane.id)-offset)>2.15);
      traffic.set(lane.id,offset);
    }
    assert.equal(traffic.size,2);
  }
});

test('the outer escort pressures an exposed berth, then switches if the castle is protected',()=>{
  const g=game();
  g.elapsed=205;
  g.converging=true;
  patrol(g,0);
  const [left,middle,right]=bears(g);
  Object.assign(left,{x:-14.6,z:3.9});
  Object.assign(middle,{x:-19,z:0});
  Object.assign(right,{x:-14.6,z:-3.9});
  const target=g.forts.find(f=>f.team==='rabbit');
  assert.equal(assignment(g,left).target,target);
  assert.equal(left.role,'lead');
  target.ward=4;
  assignment(g,left);
  assert.notEqual(left.role,'lead');
});

test('classic and chase send one contender per team and spread escorts even in overtime',()=>{
  for (const rule of ['classic','chase']) {
    const g=game('isles',rule);
    g.elapsed=beaconOpens+95;
    g.beacon.open=g.finale=true;
    for (const base of g.bases) base.online=false;
    planCrew(g);
    for (const side of sides) {
      const squad=g.units.filter(u=>u.team===side && u.id!==g.active);
      const jobs=squad.map(u=>assignment(g,u));
      assert.equal(squad.filter(u=>u.role==='runner').length,1);
      assert.equal(jobs.filter(({goal})=>Math.hypot(goal.x,goal.z)<=beaconRadius).length,1);
      const escorts=jobs.filter(({goal})=>Math.hypot(goal.x,goal.z)>beaconRadius);
      if (escorts.length>1) assert.ok(distance(escorts[0].goal,escorts[1].goal)>5);
    }
  }
});
