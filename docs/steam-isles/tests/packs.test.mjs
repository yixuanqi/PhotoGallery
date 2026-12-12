import test from 'node:test';
import assert from 'node:assert/strict';
import {match,play,step,ready,clearHull} from '../bay/match.js';
import {models} from '../bay/expedition.js';
import {ferryPassable} from '../bay/ferry.js';
import {passable,surface} from '../bay/tides.js';
import {damageFort} from '../bay/siege.js';
import {initPacks,stepPacks,canCollect,packTypes,packInterval,pickupRadius} from '../bay/packs.js';

function field(seed=123,map='isles') {
  return match('duck',seed,'brawl',map);
}
function acquire(g,u,kind) {
  g.packs=[{id:0,kind,x:u.x,z:u.z}];
  stepPacks(g,step);
  assert.equal(g.packs.length,0);
}
function advance(g,n) {
  for (let i=0;i<n;i++) stepPacks(g,step);
}
function driving(kind) {
  const g=field(), u=g.units[0];
  g.ticks=ready/step;
  for (const driver of g.units) driver.think=100;
  g.packs=[];
  if (kind) acquire(g,u,kind);
  return g;
}

test('seeded supply waves rotate four effects fairly without using the driver RNG',()=>{
  for (const map of ['isles','ferry']) {
    const positions=new Set();
    for (let seed=1;seed<=12;seed++) {
      const g=field(seed,map), copy=field(seed,map);
      const offers=Array.from({length:4},()=>new Set());
      assert.deepEqual(copy.packs,g.packs);
      for (let wave=0;wave<4;wave++) {
        assert.equal(g.packs.length,4);
        assert.equal(new Set(g.packs.map(p=>p.kind)).size,4);
        for (const p of g.packs) {
          offers[p.id%4].add(p.kind);
          positions.add([p.x,p.z].join(','));
          assert.ok(clearHull(p.x,p.z,0,g.solids,g.bounds));
          assert.ok(clearHull(p.x,p.z,Math.PI/2,g.solids,g.bounds));
          assert.equal(surface(p.x,p.z),'grass');
          assert.ok(passable(p.x,p.z,1.85,1));
          if (g.ferry) assert.ok(ferryPassable({pair:-1},p.x,p.z,1));
          assert.ok(g.units.every(u=>Math.hypot(p.x-u.x,p.z-u.z)>pickupRadius));
        }
        advance(g,packInterval/step-1);
        assert.equal(g.packWave,wave+1);
        stepPacks(g,step);
      }
      assert.ok(offers.every(set=>set.size===4));
      assert.equal(g.random(),copy.random());
    }
    assert.ok(positions.size>=16);
  }
});

test('a blocked bridge approach falls back to a free stretch on the same shore',()=>{
  for (const map of ['isles','ferry']) {
    const g=field(1,map);
    g.converging=true;
    for (const [i,[x,z]] of [[17,5],[17,-5],[18,8],[18,-8]].entries())
      Object.assign(g.units[i],{x,z});
    g.packTime=step;
    stepPacks(g,step);
    assert.equal(g.packs.length,4);
    assert.ok(g.packs[0].x>=20);
    for (const p of g.packs) assert.ok(g.units.every(u=>Math.hypot(u.x-p.x,u.z-p.z)>2.5));
  }
});

test('a contested pack goes to the closest live driver once, excluding echoes',()=>{
  const g=field(), [a,b,c]=g.units, events=[];
  g.emit=(event,data)=>events.push([event,data]);
  const p={id:4,kind:'speed',x:18,z:-2};
  g.packs=[p];
  g.echo={...a,x:p.x,z:p.z,echo:true};
  Object.assign(a,{x:p.x,z:p.z+pickupRadius+.01});
  Object.assign(c,{x:p.x,z:p.z,hp:0});
  assert.equal(canCollect(g,g.echo,p),false);
  stepPacks(g,step);
  assert.equal(g.packs.length,1);
  a.x=p.x+1;
  a.z=p.z;
  Object.assign(b,{x:p.x+.5,z:p.z});
  stepPacks(g,step);
  assert.equal(a.buff,null);
  assert.equal(b.buff.kind,p.kind);
  assert.deepEqual(events,[['pickup',{...p,team:b.team,owner:b.id}]]);
  assert.equal(canCollect(g,b,{kind:'rapid'}),false);
  assert.equal(canCollect(g,b,{kind:'shield'}),true);
  advance(g,packTypes.speed.seconds/step-1);
  assert.ok(b.buff.left>0);
  stepPacks(g,step);
  assert.equal(b.buff,null);
  assert.equal(events.length,1);
});

test('movement, cooldown and outgoing damage use the collected effect with no base model mutation',()=>{
  const run=kind=>{
    const g=driving(kind), u=g.units[0], x=u.x;
    play(g,{throttle:1,forward:true});
    return {distance:x-u.x,delay:u.shot};
  };
  const plain=run(null);
  assert.ok(Math.abs(run('speed').distance/plain.distance-packTypes.speed.factor)<1e-8);
  assert.equal(run('rapid').delay,models.standard.delay/packTypes.rapid.factor);
  const g=driving('power'), target=g.units[3];
  Object.assign(target,{x:15,z:0,speed:0});
  g.units[0].buff.left=step;
  play(g,{forward:true});
  assert.equal(g.units[0].buff,null);
  for (let i=0;i<20;i++) play(g);
  assert.equal(target.maxHp-target.hp,models.standard.power*packTypes.power.factor);
  for (let i=0;i<Math.ceil(models.standard.delay/step);i++) play(g);
  play(g,{forward:true});
  for (let i=0;i<20;i++) play(g);
  assert.equal(target.maxHp-target.hp,models.standard.power*(packTypes.power.factor+1));
  assert.deepEqual([models.standard.speed,models.standard.delay,models.standard.power],[6.4,.45,10]);
});

test('driving over a normal drop grants speed, continuous fire responds to rapid and castle hits respect ward',()=>{
  for (const map of ['isles','ferry']) {
    const g=field(3,map);
    const p=g.packs.find(p=>p.x===16);
    assert.equal(p.kind,'speed');
    for (let i=0;i<ready/step+45;i++) play(g,{throttle:1});
    assert.equal(g.units[0].buff.kind,'speed');
    assert.ok(!g.packs.includes(p));
  }
  const rapid=driving('rapid'), plain=driving(null);
  for (let i=0;i<70;i++) {
    play(rapid,{forward:true});
    play(plain,{forward:true});
  }
  assert.equal(plain.shots,3);
  assert.equal(rapid.shots,5);
  const g=driving('shield'), fort=g.forts[0];
  const hit=()=>{
    g.orbs.push({x:fort.x+fort.r+.25,z:fort.z,dx:-1,dz:0,owner:3,team:'bear'});
    play(g);
  };
  fort.ward=step;
  hit();
  assert.equal(fort.maxHp-fort.hp,4);
  assert.equal(fort.ward,0);
  hit();
  assert.equal(fort.maxHp-fort.hp,14);
});

test('castle protection stacks with one personal buff, survives driver loss and ends on time',()=>{
  const g=field(), u=g.units[0], fort=g.forts[0];
  const hit=()=>damageFort(g,{x:fort.x,z:fort.z,owner:3,team:'bear'},10);
  acquire(g,u,'power');
  acquire(g,u,'shield');
  assert.equal(u.buff.kind,'power');
  assert.equal(fort.ward,packTypes.shield.seconds);
  assert.equal(canCollect(g,g.units[1],{kind:'shield'}),false);
  hit();
  assert.equal(fort.lastDamage,4);
  u.hp=0;
  stepPacks(g,step);
  assert.equal(u.buff,null);
  assert.ok(fort.ward>0);
  advance(g,packTypes.shield.seconds/step-1);
  assert.equal(fort.ward,0);
  hit();
  assert.equal(fort.lastDamage,10);
  fort.hp=0;
  assert.equal(canCollect(g,g.units[1],{kind:'shield'}),false);
  acquire(g,g.units[3],'shield');
  g.finale=true;
  stepPacks(g,step);
  assert.ok(g.forts.every(f=>!f.ward));
  advance(g,packInterval/step);
  assert.equal(g.packs.length,4);
  assert.ok(g.packs.every(p=>p.kind!=='shield'));
});

test('countdown, paused and ended clocks freeze packs, and legacy maps have no drops',()=>{
  const g=field(), initial=structuredClone(g.packs);
  for (let i=0;i<ready/step;i++) play(g);
  assert.deepEqual(g.packs,initial);
  assert.equal(g.packTime,packInterval);
  acquire(g,g.units[0],'rapid');
  stepPacks(g,0);
  g.winner='bear';
  stepPacks(g,step);
  assert.equal(g.units[0].buff.left,packTypes.rapid.seconds);
  assert.deepEqual(field().packs,initial);
  for (const mode of ['castle','survival','relay']) {
    const old=match('duck',1,mode);
    initPacks(old);
    stepPacks(old,step);
    for (let i=0;i<ready/step+60;i++) play(old,{throttle:1,forward:true});
    assert.equal(old.packs,undefined);
    assert.equal(old.units[0].buff,undefined);
    assert.ok(old.shots>0);
  }
});
