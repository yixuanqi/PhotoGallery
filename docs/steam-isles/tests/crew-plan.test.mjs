import assert from 'node:assert/strict';
import test from 'node:test';
import {match,play,ready,step,clearHull} from '../bay/match.js';
import {sides} from '../bay/expedition.js';
import {surface,beaconRadius,landfall,beaconOpens,inBeam,tideAt} from '../bay/tides.js';
import {planCrew,dutyGoal} from '../bay/crew-plan.js';

function squad(at=landfall,order='chase') {
  const g=match('duck',0,'brawl');
  g.elapsed=at;
  g.tide=tideAt(at);
  g.beacon.open=at>=beaconOpens;
  g.order=order;
  return g;
}
const roles=(g,team=g.team)=>g.units.filter(u=>u.team===team && u.duty).map(u=>u.duty).sort();

test('autonomous teams send one runner on opening, with attack and defence taking priority',()=>{
  const g=squad(landfall,'auto');
  planCrew(g);
  assert.ok(!g.units.some(u=>u.duty));
  g.elapsed=beaconOpens;
  g.beacon.open=true;
  planCrew(g);
  for (const team of sides) assert.deepEqual(roles(g,team),['runner']);
  assert.ok(!g.units[g.active].duty);
  for (const order of ['chase','attack','defend']) {
    g.order=order;
    planCrew(g);
    assert.deepEqual(roles(g),order==='chase' ? ['runner','support'] : []);
    assert.deepEqual(roles(g,'bear'),['runner']);
  }
  g.active=-1;
  planCrew(g);
  for (const team of sides) assert.deepEqual(roles(g,team),['runner']);
});

test('high tide favours a longer clear deck route over a shorter ford',()=>{
  for (const deep of [false,true]) {
    const g=squad(), [,a,b]=g.units;
    g.tide=tideAt(deep ? 40 : 0);
    Object.assign(a,{x:18,z:0});
    Object.assign(b,{x:9.8,z:9.8});
    planCrew(g);
    assert.equal((deep ? a : b).duty,'runner');
  }
});

test('a small lead preserves assignments, a loss or driver change forces immediate relief',()=>{
  const g=squad(), [driver,a,b]=g.units;
  Object.assign(a,{x:9,z:0});
  Object.assign(b,{x:14,z:0});
  planCrew(g);
  assert.equal(a.duty,'runner');
  g.elapsed+=.26;
  b.x=8.5;
  planCrew(g);
  assert.equal(a.duty,'runner');
  a.hp=0;
  planCrew(g);
  assert.equal(a.duty,null);
  assert.equal(b.duty,'runner');
  g.active=b.id;
  planCrew(g);
  assert.equal(b.duty,null);
  assert.equal(driver.duty,'runner');
});

test('support clears the deck and guards the threatened bank outside the circle on all four sides',()=>{
  const g=match('duck',0,'brawl');
  g.ticks=(ready+landfall)/step-1;
  play(g,{order:1});
  const u=g.units.find(v=>v.duty==='support'), enemy=g.units[3];
  for (const v of g.units) if (v.team!==g.team && v!==enemy) v.hp=0;
  for (const [x,z] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    Object.assign(enemy,{x:x*12,z:z*12});
    Object.assign(u,{x:-x*8,z:-z*8});
    const post=dutyGoal(g,u);
    assert.ok(post.waypoint && post.patrol);
    assert.equal(surface(post.x,post.z),'grass');
    assert.ok(post.x*x+post.z*z>beaconRadius);
    for (let i=0;i<16;i++) assert.ok(clearHull(post.x,post.z,i*Math.PI/8,g.solids,g.bounds));
  }
});

test('runner leads the light and makes room when the driver is already in it',()=>{
  const g=squad(beaconOpens), driver=g.units[g.active];
  planCrew(g);
  const runner=g.units.find(u=>u.team===g.team && u.duty==='runner');
  Object.assign(runner,{x:4,z:-.5});
  const goal=dutyGoal(g,runner);
  assert.ok(inBeam(goal,g.beacon.angle) && goal.z>0);
  Object.assign(driver,{x:4,z:0});
  assert.equal(dutyGoal(g,driver),null);
  const cover=dutyGoal(g,runner);
  assert.ok(Math.hypot(cover.x-driver.x,cover.z-driver.z)>3 && cover.z>goal.z);
});

test('each squad can cross into the ring without parking support on a bridge',()=>{
  for (const start of [landfall,beaconOpens]) for (const team of sides) {
    const g=match(team,0,'brawl');
    g.ticks=(ready+start)/step-1;
    const crew=g.units.filter(u=>u.team===team && u.id!==g.active);
    let entered=false,stopped=0;
    for (let i=0;i<8/step && !g.winner;i++) {
      play(g,{order:i===0 ? 1 : 0});
      if (crew.some(u=>u.duty==='runner' && Math.hypot(u.x,u.z)<=beaconRadius)) entered=true;
      if (crew.some(u=>u.duty==='support' && surface(u.x,u.z)==='bridge' && Math.abs(u.speed)<.1)) stopped+=step;
    }
    assert.ok(entered && stopped<1,`${team} at ${start}s: entered=${entered}, stopped=${stopped}s`);
  }
});
