import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../bay/routes.js';
import { river, passable, bankMargin } from '../bay/tides.js';
import { isles } from '../bay/expedition.js';

function walk(g,start,goal) {
  const u={...start}, crossings=[];
  for (let i=0;i<120;i++) {
    const point=route(g,u,goal);
    if (point!==goal) assert.ok(point.waypoint && point.patrol);
    const dx=point.x-u.x, dz=point.z-u.z, d=Math.hypot(dx,dz);
    assert.ok(d>0,'Movement must not deadlock on a waypoint');
    const step=Math.min(.9,d)/d;
    for(let j=1;j<=6;j++) {
      const x=u.x+dx*step*j/6, z=u.z+dz*step*j/6;
      assert.ok(passable(x,z,g.tide.deep,bankMargin(g.tide.deep)),'Driver entered deep water');
      assert.ok(!g.solids.some(r=>r.hp!==0 && Math.hypot(x-r.x,z-r.z)<r.r+.98),'Driver clipped cover');
      if (Math.abs(Math.hypot(x,z)-river.radius)<.1) crossings.push({x,z});
    }
    u.x+=dx*step;
    u.z+=dz*step;
    if (Math.hypot(u.x-goal.x,u.z-goal.z)<1) return crossings;
  }
  assert.fail('Driver never reached the objective');
}

test('four off-centre approaches use the corresponding bridge at high tide',()=>{
  const g={tide:{deep:1.85},solids:isles.cover};
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    const start={x:dx*23-dz*6,z:dz*23+dx*6};
    const goal={x:dx*5,z:dz*5,patrol:true};
    const crossings=walk(g,start,goal);
    assert.ok(crossings.length>0);
    for (const p of crossings) {
      assert.ok(dx*p.x+dz*p.z>river.radius-1);
      assert.ok(Math.abs(dx*p.z-dz*p.x)<river.deck);
    }
  }
});

test('receding water reopens a diagonal shortcut without redirecting drivers on the same bank',()=>{
  const g={tide:{deep:0},solids:[]};
  const start={x:17,z:15},goal={x:4,z:3},nearby={x:17,z:7};
  assert.equal(route(g,start,goal),goal);
  g.tide.deep=1.85;
  assert.equal(route(g,start,nearby),nearby);
  assert.ok(route(g,start,goal).waypoint);
  assert.ok(walk(g,start,goal).length);
  g.tide.deep=0;
  assert.equal(route(g,start,goal),goal);
});

test('drivers avoid a castle on a bridge, then reuse the bridge after it moves or falls',()=>{
  const fort={x:river.radius,z:0,r:1.96,hp:100};
  const g={tide:{deep:1.85},solids:[...isles.cover,fort]};
  const start={x:18,z:0},goal={x:5,z:0};
  assert.ok(route(g,start,goal).waypoint);
  const crossings=walk(g,start,goal);
  assert.ok(crossings.length>0 && crossings.every(p=>p.x<river.deck));
  fort.x=-16;
  assert.equal(route(g,start,goal),goal);
  fort.x=river.radius;
  fort.hp=0;
  assert.equal(route(g,start,goal),goal);
});

test('a driver lifted to the edge of rising water can still move towards a bridge',()=>{
  for (const deep of [.05,1.85]) {
    const g={tide:{deep},solids:isles.cover};
    const x=(river.radius+deep+bankMargin(deep)+.001)/Math.SQRT2;
    assert.ok(walk(g,{x,z:x},{x:5,z:0}).length);
  }
});

test('after all four castles dock, drivers can curve around the tower inside the ring',()=>{
  const h=6.65/Math.SQRT2;
  const forts=[-h,h].flatMap(x=>[-h,h].map(z=>({x,z,r:1.96,hp:100})));
  const g={tide:{deep:1.85},solids:[...isles.cover,...forts]};
  assert.equal(walk(g,{x:5,z:0},{x:-5,z:0}).length,0);
});

test('repeated routes curve around the lighthouse and leave the next driver independent',t=>{
  const g={tide:{deep:1.85},solids:isles.cover};
  assert.equal(walk(g,{x:-5,z:0},{x:5,z:0}).length,0);
  const started=performance.now();
  let detours=0;
  for(let i=0;i<500;i++) {
    const u={x:i%2 ? 18 : -18,z:i%11-5};
    const goal={x:-Math.sign(u.x)*5,z:0};
    if (route(g,u,goal).waypoint) detours++;
  }
  assert.equal(detours,500);
  t.diagnostic('500 detours in '+(performance.now()-started).toFixed(1)+' ms');
});
