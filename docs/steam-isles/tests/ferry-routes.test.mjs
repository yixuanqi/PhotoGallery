import test from 'node:test';
import assert from 'node:assert/strict';
import {match,play,step,ready} from '../bay/match.js';
import {sides} from '../bay/expedition.js';
import {route,flankGoal} from '../bay/routes.js';
import {clearance,ferry,lanes,ferryPassable,onCrossing,toLocal,toWorld} from '../bay/ferry.js';
import {passable} from '../bay/tides.js';
import {command} from '../bay/tactics.js';

// Walk the actual path including its smoothed segments. Testing just grid
// nodes would miss a diagonal crossing the tip of a closed inlet.
function walk(g,lane,side) {
  const car=toWorld(lane,ferry.center,side*6.8);
  const goal=toWorld(lane,ferry.center,-side*6.8);
  let length=0;
  const decks=new Set();
  for(let i=0;i<100;i++) {
    const p=route(g,car,goal), x=p.x-car.x,z=p.z-car.z;
    const dist=Math.hypot(x,z);
    assert.ok(dist>0,'stalled at waypoint');
    const travel=Math.min(.7,dist);
    car.course=Math.atan2(z,x);
    length+=travel;
    for(let j=0;j<5;j++) {
      car.x+=x*travel/(5*dist);
      car.z+=z*travel/(5*dist);
      assert.ok(ferryPassable(g.ferry,car.x,car.z,clearance));
      assert.ok(passable(car.x,car.z,g.tide.deep,clearance));
      assert.ok(!g.solids.some(s=>Math.hypot(car.x-s.x,car.z-s.z)<s.r+.98));
      const deck=onCrossing(car.x,car.z);
      if (deck>=0) decks.add(deck);
    }
    if (Math.hypot(car.x-goal.x,car.z-goal.z)<.9) return {decks,length};
  }
  assert.fail('unreachable shore on lane '+lane.id);
}

test('all four ferries shorten a shore transfer in either direction at both tides',()=>{
  for(const lane of lanes) for(const side of [-1,1]) for(const deep of [0,1.85]) {
    const g=match('duck',0,'brawl','ferry');
    g.tide.deep=deep;
    g.ferry.pair=lane.id%2;
    const direct=walk(g,lane,side);
    assert.deepEqual([...direct.decks],[lane.id]);
    g.ferry.pair=1-lane.id%2;
    g.ferry.held=[lane.id];
    const detour=walk(g,lane,side);
    assert.equal(detour.decks.size,0);
    assert.ok(direct.length<detour.length);
  }
});

test('a warning diverts newcomers but sends drivers on the deck to the far bank',()=>{
  for(const lane of lanes) for(const side of [-1,1]) {
    const g=match('duck',0,'brawl','ferry');
    Object.assign(g.ferry,{pair:lane.id%2,warning:true,seconds:4});
    assert.equal(walk(g,lane,side).decks.size,0);
    const car={...toWorld(lane,ferry.center,-side*2),course:lane.angle+side*Math.PI/2};
    const exit=route(g,car,toWorld(lane,ferry.center,-side*7));
    const {u,v}=toLocal(lane,exit.x,exit.z);
    assert.ok(exit.waypoint && side*v>ferry.span && Math.abs(u-ferry.center)<ferry.width-clearance);
  }
});

test('only autonomous wings take the shortcut, yielding to team orders and convergence',()=>{
  const g=match('bear',4,'brawl','ferry');
  const roles=()=>g.units.filter(u=>flankGoal(g,u)).map(u=>u.team);
  assert.deepEqual(roles(),sides);
  for (const order of ['attack','defend']) {
    command(g,1);
    assert.equal(g.order,order);
    assert.deepEqual(roles(),sides.filter(s=>s!==g.team));
  }
  command(g,1);
  assert.deepEqual(roles(),sides);
  g.ferry.warning=true;
  assert.deepEqual(roles(),[]);
  g.ferry.warning=false;
  g.converging=true;
  assert.deepEqual(roles(),[]);
});

test('in live opening traffic one wing per team crosses the first pair in both directions',()=>{
  for(const seed of [0,4]) {
    const g=match('duck',seed,'brawl','ferry');
    const wings=g.units.filter(u=>flankGoal(g,u));
    assert.equal(wings.length,4);
    const entries=new Map(),arrived=new Set();
    for(let i=0;i<(ready+8)/step;i++) {
      play(g);
      for(const u of wings) {
        if(!u.hp || u.returns || arrived.has(u.team)) continue;
        const id=onCrossing(u.x,u.z), from=entries.get(u.id);
        if(id>=0 && !from) {
          const lane=lanes[id];
          assert.equal(id%2,g.ferry.pair);
          entries.set(u.id,{lane,v:toLocal(lane,u.x,u.z).v});
        } else if(id<0 && from && toLocal(from.lane,u.x,u.z).v*from.v<0) {
          arrived.add(u.team);
        }
      }
    }
    assert.deepEqual(arrived,new Set(sides));
  }
});
