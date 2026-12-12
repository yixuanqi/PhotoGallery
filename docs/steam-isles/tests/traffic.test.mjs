import test from 'node:test';
import assert from 'node:assert/strict';
import {match,play,ready,step,clearHull} from '../bay/match.js';
import {bankMargin,passable} from '../bay/tides.js';
import {ferryPassable,clearance,lanes,onCrossing,toLocal} from '../bay/ferry.js';

function stage(map='isles',time=0) {
  const g=match('duck',1,'brawl',map);
  for (const u of g.units) u.think=999;
  g.packs=[];
  g.ticks=(ready+time)/step;
  return g;
}
function check(g,cars) {
  for(const u of cars) {
    const {x,z,yaw}=u;
    assert.ok(clearHull(x,z,yaw,g.solids,g.bounds),'hull at '+[x,z]);
    assert.ok(passable(x,z,g.tide.deep,bankMargin(g.tide.deep)));
    assert.ok(ferryPassable(g.ferry,x,z,clearance));
  }
}

test('a driver can pass a stationary car on a full-tide bridge without changing heading',()=>{
  for(const map of ['isles','ferry']) for(const id of [1,4]) for(const throttle of [1,-1]) {
    const g=stage(map,36),p=g.units[0],other=g.units[id];
    const yaw=throttle===1 ? Math.PI : 0;
    Object.assign(p,{x:15.1,z:0,yaw});
    Object.assign(other,{x:10.6,z:0,yaw:0});
    for(let i=0;i<152;i++) {
      play(g,{throttle});
      assert.equal(p.yaw,yaw);
      check(g,[p,other]);
    }
    assert.ok(p.x<8.4,'stuck on the bridge at '+[p.x,p.z,other.x,other.z]);
    assert.ok(Math.hypot(other.x-p.x,other.z-p.z)>1.93);
  }
});

test('a vehicle against the shore does not trap a second driver or lock the steering',()=>{
  for(const map of ['isles','ferry']) {
    const g=stage(map),p=g.units[0],blocker=g.units[1];
    Object.assign(p,{x:31.4,z:1.5,yaw:0});
    Object.assign(blocker,{x:34.5,z:1.5,yaw:0});
    for(let i=0;i<48;i++) {
      play(g,{throttle:1});
      check(g,[p,blocker]);
    }
    assert.ok(Math.hypot(blocker.x-p.x,blocker.z-p.z)>1.93);
    for(let i=0;i<60;i++) play(g,{throttle:-1,turn:1});
    assert.ok(p.yaw>2.5);
    assert.ok(Math.hypot(blocker.x-p.x,blocker.z-p.z)>3.5);
  }
});

test('a driver holding forward can clear a crowded diagonal ferry against live traffic',()=>{
  for (const seed of [1,2,3,8,9,10,11,16,17,18,19,24]) {
    const g=match('duck',seed,'brawl','ferry'), p=g.units[0];
    let deck=false, passed=false, contact=false;
    const drive=(seconds,keys)=>{
      for (let n=0;n<Math.round(seconds/step);n++) {
        play(g,keys);
        if (onCrossing(p.x,p.z)===0) deck=true;
        if (deck && toLocal(lanes[0],p.x,p.z).v < -4.2) passed=true;
        if (g.units.some(v=>v!==p && v.hp && Math.hypot(p.x-v.x,p.z-v.z)<3.1)) contact=true;
        check(g,[p]);
      }
    };
    drive(ready,{});
    drive(.4,{turn:1});
    drive(1.7,{throttle:1});
    drive(.2,{throttle:1,turn:-1});
    drive(2.7,{throttle:1});
    assert.ok(contact && passed && p.hp && !p.returns,'failed to pass live traffic for seed '+seed);
  }
});

test('surface feedback and actual displacement agree for roads, grass, mud and water',()=>{
  const stride=(map,x,z)=>{
    const g=stage(map),p=g.units[0];
    for (const v of g.units.slice(1)) v.hp=0;
    Object.assign(p,{x,z,yaw:0,speed:6.4});
    play(g,{throttle:1});
    return [p.ground,Math.round((p.x-x)/step/6.4*100)];
  };
  assert.deepEqual(stride('isles',17,5),['trail',122]);
  assert.deepEqual(stride('ferry',19,7.4),['trail',122]);
  assert.deepEqual(stride('isles',14.5,14.5),['mud',68]);
  assert.deepEqual(stride('ferry',22.6,3.25),['mud',68]);
  assert.deepEqual(stride('isles',20,0),['grass',100]);
  assert.equal(stride('isles',7.5,7.5)[1],60);
});
