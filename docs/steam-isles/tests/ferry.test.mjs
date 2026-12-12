import test from 'node:test';
import assert from 'node:assert/strict';
import {match,play,step,ready} from '../bay/match.js';
import {ferry,lanes,toWorld,toLocal,ferryLane,ferryHeight,clearance,onCrossing,
  turnBridges,exitLane,ferryPassable,releaseDecks} from '../bay/ferry.js';
import {battlefield} from '../bay/brawl.js';
import {patrol} from '../bay/siege.js';
import {surface,passable,bankMargin} from '../bay/tides.js';

function setup(id=0,t=1,team='duck') {
  const g=match(team,(id%2)*4,'brawl','ferry');
  g.ticks=Math.round((ready+t)/step);
  battlefield(g,t);
  for (const car of g.units) car.think=1e4;
  return g;
}
const place=(car,lane,v,u=ferry.center)=>Object.assign(car,toWorld(lane,u,v),{
  speed:0,yaw:lane.angle+Math.PI/2,think:1e4,gas:0,
});

test('two opposing spans rotate independently of the tide, forecast exactly five seconds early',()=>{
  for (const first of [0,1]) {
    const g=setup(first);
    for (let cycle=0;cycle<12;cycle++) for (const t of [0,24.99,25,29.99]) {
      g.elapsed=cycle*30+t;
      turnBridges(g);
      const b=g.ferry;
      assert.equal(b.pair,first^(cycle%2));
      assert.equal(b.warning,t>=25);
      assert.equal(b.seconds,Math.ceil(30-t));
      assert.deepEqual(b.held,[]);
      for (const lane of lanes) {
        const {x,z}=toWorld(lane,ferry.center,0);
        assert.equal(ferryLane(x,z),lane);
        assert.equal(ferryPassable(b,x,z,clearance),lane.id%2===b.pair);
        assert.equal(ferryHeight(b,x,z),lane.id%2===b.pair ? .16 : 0);
      }
    }
  }
});

test('neighbouring crews have room to choose a road before opening contact',()=>{
  const g=setup();
  for (const u of g.units) {
    for (const v of g.units) if (v.team!==u.team) assert.ok(Math.hypot(u.x-v.x,u.z-v.z)>17);
    for (const p of g.solids) assert.ok(Math.hypot(p.x-u.x,p.z-u.z)>p.r+1.5);
  }
});

test('the player can drive either way across all four decks with unchanged heading',()=>{
  for (const lane of lanes) for (const sign of [-1,1]) {
    const g=setup(lane.id), car=g.units[g.active];
    for (const u of g.units) if (u!==car) u.hp=0;
    place(car,lane,-sign*5);
    car.yaw=lane.angle+sign*Math.PI/2;
    const start=car.yaw;
    for (let i=0;i<112;i++) {
      play(g,{throttle:1});
      assert.ok(ferryPassable(g.ferry,car.x,car.z,clearance));
    }
    assert.ok(sign*toLocal(lane,car.x,car.z).v>5);
    assert.equal(car.yaw,start);
  }
});

test('closed inlets stop a boosted crossing but allow reversing and steering away',()=>{
  for (const lane of lanes) for (const team of ['duck','rabbit','bear','squirrel']) {
    const g=setup(1-lane.id%2,1,team), car=g.units[g.active];
    for (const u of g.units) if (u!==car) u.hp=0;
    place(car,lane,-5);
    const start=car.yaw;
    for (let n=0;n<60;n++) play(g,{throttle:1,dash:!n});
    const edge=toLocal(lane,car.x,car.z).v;
    assert.ok(edge<=-ferry.half-clearance && edge>-4.12);
    for (let n=0;n<26;n++) play(g,{throttle:-1});
    for (let n=0;n<26;n++) play(g,{throttle:-1,turn:1});
    assert.ok(car.yaw>start+.9);
    assert.ok(toLocal(lane,car.x,car.z).v<edge-.2);
  }
});

test('only occupied old decks stay up until the last living driver leaves, with no new entry',()=>{
  for (const lane of lanes) {
    const g=setup(lane.id,29.5), [a,b]=g.units;
    place(a,lane,-2);
    place(b,lane,2);
    const opposite=lanes[(lane.id+2)%4];
    g.echo=toWorld(opposite,ferry.center,0);
    g.botTapes[0].echo=g.echo;
    const original=[a.x,a.z,b.x,b.z];
    battlefield(g,30);
    assert.deepEqual(g.ferry.held,[lane.id]);
    assert.deepEqual([a.x,a.z,b.x,b.z],original);
    assert.equal(exitLane(g.ferry,a),lane.id);
    assert.ok(ferryHeight(g.ferry,b.x,b.z)>.15);
    assert.ok(!ferryPassable(g.ferry,a.x,a.z));
    assert.ok(ferryPassable(g.ferry,a.x,a.z,clearance,exitLane(g.ferry,a)));
    place(a,lane,-5);
    releaseDecks(g);
    assert.equal(exitLane(g.ferry,a),-1);
    assert.equal(exitLane(g.ferry,b),lane.id);
    b.hp=0;
    releaseDecks(g);
    assert.deepEqual(g.ferry.held,[]);
    assert.equal(ferryHeight(g.ferry,b.x,b.z),0);
  }
});

test('a held deck never locks player steering or forcibly moves a parked driver',()=>{
  const g=setup(0,29.9), p=g.units[0], lane=lanes[0];
  place(p,lane,0);
  for (const u of g.units) if (u!==p) u.hp=0;
  const start={x:p.x,z:p.z,yaw:p.yaw};
  for(let n=0;n<60;n++) play(g);
  assert.deepEqual({x:p.x,z:p.z,yaw:p.yaw},start);
  assert.deepEqual(g.ferry.held,[0]);
  for(let n=0;n<57;n++) play(g,{throttle:1});
  assert.deepEqual(g.ferry.held,[]);
  assert.ok(toLocal(lane,p.x,p.z).v>ferry.half+clearance);
  for(let n=0;n<66;n++) play(g,{throttle:-1});
  assert.equal(onCrossing(p.x,p.z),-1);
  assert.ok(toLocal(lane,p.x,p.z).v>ferry.half);
});

test('all four castles stay on their own main decks and never cross an inlet',()=>{
  const g=setup(), crossed=new Set();
  for (let n=0;n<=190/step;n++) {
    battlefield(g,n*step);
    patrol(g,step);
    for (const c of g.forts) {
      assert.ok(ferryPassable({pair:-1},c.x,c.z,c.r));
      assert.ok(passable(c.x,c.z,g.tide.deep,bankMargin(g.tide.deep)));
      if (surface(c.x,c.z)==='bridge') crossed.add(c.team);
    }
  }
  assert.equal(crossed.size,4);
  assert.ok(g.forts.every(c=>Math.hypot(c.x,c.z)<7));
});

test('ferry belongs only to four-team play and never leaks to previous maps or new rounds',()=>{
  for (const mode of ['castle','relay','survival']) {
    const g=match('duck',1,mode,'ferry');
    assert.equal(g.mapId,'bay');
    assert.ok(!g.ferry && !g.beacon);
  }
  const g=match('duck',0,'brawl','ferry','heavy','classic',true);
  assert.ok(g.ferry.warning && !g.beacon.chase && g.ferry.seconds===5);
  assert.equal(g.elapsed,205);
  assert.equal(g.units[0].model,'heavy');
  assert.ok(!match('duck',1,'brawl').ferry);
  assert.equal(match('duck',1,'brawl','ferry').ferry.seconds,30);
});
