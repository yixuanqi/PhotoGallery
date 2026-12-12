import {test} from 'node:test';
import assert from 'node:assert/strict';
import {islands,models,campDepth} from '../bay/expedition.js';
import {match,play,ready,step} from '../bay/match.js';
import {passable} from '../bay/tides.js';
import {ferryPassable,clearance} from '../bay/ferry.js';
import {terrainAt,trailDistance,trailRadius,paths,ringRadius} from '../bay/terrain.js';

test('all four crews have clear spawn, patrol, repair and pickup space',()=>{
  for (const [id,field] of Object.entries(islands)) {
    assert.deepEqual(field.bounds,{x:36,z:36});
    const g=match('duck',17,'brawl',id);
    for (const p of field.cover) {
      for (const u of [...g.bases,...g.units])
        assert.ok(Math.hypot(p.x-u.x,p.z-u.z)>p.r+(u.r??1.5));
      // A swept circle over the castle's complete patrol segment.
      const a=Math.max(Math.abs(p.x),Math.abs(p.z)), b=Math.min(Math.abs(p.x),Math.abs(p.z));
      assert.ok(Math.hypot(campDepth-a,Math.max(0,b-7))>p.r+g.forts[0].r);
      for(const [x,z] of [[17,5],[28,12]]) assert.ok(Math.hypot(a-x,b-z)>p.r+2.3);
      assert.ok(trailDistance(id,p.x,p.z)>p.r+trailRadius+.98);
    }
  }
});

test('both fast routes and mud patches stay off the water at high tide with all ferries folded',()=>{
  for (const id of Object.keys(islands)) {
    const closed=id==='ferry' ? {pair:-1} : null;
    const edge=islands[id].bounds.x;
    for (let x=0;x<=edge;x+=.25) for (let z=0;z<=edge;z+=.25) {
      const terrain=terrainAt(id,x,z);
      assert.equal(terrainAt(id,-z,x),terrain);
      if (terrain==='grass') continue;
      assert.ok(ferryPassable(closed,x,z,clearance) && passable(x,z,1.85,clearance));
    }
  }
});

test('fast roads connect wing spawns to the rim or ferry and leave the lighthouse unchanged',()=>{
  for (const [id,path] of Object.entries(paths)) {
    for (let i=1;i<path.length;i++) for (let n=0;n<=50;n++) {
      const [x,z]=path[i-1], [a,b]=path[i];
      assert.equal(terrainAt(id,x+(a-x)*n/50,z+(b-z)*n/50),'trail');
    }
    for (let i=-13;i<=13;i++) assert.equal(terrainAt(id,i,0),'grass');
    assert.equal(terrainAt(id,20,0),'grass');
  }
  for(let i=0;i<360;i++) {
    const a=i*Math.PI/180;
    assert.equal(terrainAt('isles',ringRadius*Math.cos(a),ringRadius*Math.sin(a)),'trail');
  }
  for(const id of ['orchard','bay','snow']) assert.equal(terrainAt(id,20.5,6.5),'grass');
});

test('a driver crossing a rut or following a road gets exactly the painted ground speed',()=>{
  for (const [id,road,mud] of [['isles',[17,5],[14.5,14.5]],['ferry',[18,8],[22.6,3.25]]]) {
    const speed=models.standard.speed;
    for (const [[x,z],kind,multiplier] of [[road,'trail',1.22],[mud,'mud',.68],[[20,0],'grass',1]]) {
      // A road can contain a speed pickup. Isolate the first tick on each
      // surface so a pickup in one sample cannot modify the next sample.
      const g=match('duck',12,'brawl',id), p=g.units[g.active];
      g.ticks=Math.round(ready/step);
      for (const u of g.units) u.think=1e4;
      Object.assign(p,{x,z,yaw:0,speed});
      play(g,{throttle:1});
      assert.equal(p.ground,kind);
      assert.ok(Math.abs(p.x-x-speed*step*multiplier)<1e-8);
    }
  }
});
