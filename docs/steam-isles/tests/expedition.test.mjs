import test from 'node:test';
import assert from 'node:assert/strict';
import { match, play, clearHull, ready, step, teamStats } from '../bay/match.js';
import { arenas, models, cycle } from '../bay/expedition.js';
import { bestRun, saveRun } from '../bay/survival.js';

const ticks = (g,n,cmd) => { for(let i=0;i<n;i++) play(g,cmd); };
function open(mode='survival',map='bay',model='standard',side='duck'){
  const g=match(side,123,mode,map,model);
  ticks(g,ready/step);
  for (const u of g.units) u.think=200;
  return g;
}
const foes = g=>g.units.filter(u=>u.team!==g.team && u.hp);
function hit(g,u,owner){
  const source=g.units[owner];
  g.orbs.push({owner,team:source.team,x:u.x,z:u.z,dx:1,dz:0});
}
function clearWave(g){
  for (const u of foes(g)){
    u.think=200;
    u.hp=1;
    hit(g,u,g.active);
  }
  play(g);
}

test('map and model choices wrap, and every starting footprint is clear on both shores',()=>{
  assert.equal(cycle(arenas,'snow'),'bay');
  assert.equal(cycle(models,'standard',-1),'heavy');
  for(const map of Object.keys(arenas)) for(const model of Object.keys(models))
    for(const side of ['duck','bear']) for(const mode of ['castle','relay','survival']){
      const g=open(mode,map,model,side);
      assert.deepEqual(g.cover,arenas[map].cover);
      assert.equal(g.units[g.active].model,model);
      for(const u of g.units.filter(u=>u.hp)) assert.ok(clearHull(u.x,u.z,u.yaw,g.solids));
      if (mode==='survival') {
        assert.equal(teamStats(g,side).alive,1);
        assert.equal(foes(g).length,1);
      } else assert.deepEqual(teamStats(g,'duck'),teamStats(g,'bear'));
    }
});

test('the same map controls the physical hull, sight lines and moving balls',()=>{
  const bay=open('relay'), orchard=open('relay','orchard'), snow=open('relay','snow');
  const a={x:-3,z:0}, b={x:3,z:0};
  assert.ok(!bay.blocks(a,b) && !snow.blocks(a,b) && orchard.blocks(a,b));
  assert.ok(!clearHull(0,0,0,orchard.solids) && clearHull(0,0,0,bay.solids));
  assert.ok(snow.blocks({x:-8,z:0},{x:8,z:0}));
  for(const g of [bay,orchard,snow]){
    Object.assign(g.units[0],a);
    Object.assign(g.units[3],b);
    play(g,{forward:true});
    ticks(g,20);
    assert.equal(g.units[3].hp,g===orchard?100:90);
  }
});

test('mobility, turn rate, dash, shot interval and echo damage follow the chosen model',()=>{
  const readings=[];
  for(const model of Object.keys(models)){
    const spec=models[model],g=open('castle','bay',model),p=g.units[0];
    ticks(g,29,{throttle:1});
    assert.ok(Math.abs(g.rolling-spec.speed)<1e-6);
    play(g,{turn:1,dash:true});
    assert.ok(Math.abs(p.yaw-spec.turn*step)<1e-8);
    assert.equal(p.dash,spec.dash);
    const r=open('castle','bay',model),target=r.units[3];
    target.x=-3;
    play(r,{forward:true});
    ticks(r,59);
    assert.equal(target.hp,spec.hp-spec.power);
    play(r,{echo:true});
    assert.equal(r.echo.model,model);
    ticks(r,32);
    assert.equal(r.units[0].echoDamage,spec.power/2);
    assert.equal(target.hp,spec.hp-spec.power*1.5);
    const s=open('relay','bay',model);
    ticks(s,120,{forward:true});
    readings.push(s.shots);
  }
  assert.ok(readings[1]>readings[0] && readings[0]>readings[2]);
});

test('camp repairs and revivals use each model’s own limit, relay preserves the teammate model',()=>{
  for(const model of ['swift','heavy']){
    const g=open('castle','snow',model,'bear'),p=g.units[g.active];
    Object.assign(p,{x:g.bases[1].x,z:0,hp:p.maxHp-15});
    ticks(g,120);
    assert.equal(p.hp,models[model].hp);
    p.hp=0;
    ticks(g,241);
    assert.equal(p.hp,models[model].hp);
    assert.equal(p.returns,1);
    const relay=open('relay','orchard',model);
    relay.units[0].hp=0;
    play(relay);
    assert.equal(relay.units[relay.active].model,'standard');
  }
});

test('clearing a wave removes old shots and echoes and grants movement-only recovery',()=>{
  const g=open('survival','bay','swift'),p=g.units[0];
  p.hp=31;
  ticks(g,70);
  play(g,{order:1,echo:true});
  assert.ok(g.echo && g.order==='auto');
  g.orbs.push({team:'bear',owner:3,x:1,z:0,dx:1,dz:0});
  clearWave(g);
  assert.equal(g.cleared,1);
  assert.equal(g.intermission,3);
  assert.equal(p.hp,61);
  assert.ok(!g.echo && !g.orbs.length && !g.tape.length);
  assert.equal(g.incoming.length,2);
  const before=p.x;
  ticks(g,179,{throttle:1,echo:true,forward:true});
  assert.ok(p.x>before && !g.shots && !g.tape.length);
  assert.equal(foes(g).length,0);
  const locations=g.incoming.map(u=>[u.x,u.z]);
  play(g);
  assert.equal(g.wave,2);
  assert.deepEqual(foes(g).map(u=>[u.x,u.z]),locations);
  assert.ok(foes(g).every(u=>u.wait>0 && Math.hypot(p.x-u.x,p.z-u.z)>3));
  assert.equal(g.incoming.length,0);
});

test('warning shifts away from a camping player and the new wave uses the announced locations',()=>{
  const g=open('survival','orchard');
  clearWave(g);
  const start=g.incoming[0], firstX=start.x;
  Object.assign(g.units[0],{x:firstX,z:start.z});
  play(g);
  assert.equal(start.x,-firstX);
  ticks(g,179);
  assert.ok(foes(g).some(u=>u.x===start.x && u.z===start.z));
});

test('waves keep going beyond 90 seconds without revives, and simultaneous loss ends the run',()=>{
  for(const map of Object.keys(arenas)){
    const g=open('survival',map,'heavy','bear');
    for(let wave=1;wave<=33;wave++){
      assert.equal(g.wave,wave);
      assert.equal(foes(g).length,wave===1 ? 1 : wave<=3 ? 2 : 3);
      for(const u of foes(g)) assert.ok(clearHull(u.x,u.z,u.yaw,g.solids));
      clearWave(g);
      ticks(g,180);
      assert.equal(g.winner,null);
    }
    const p=g.units[g.active];
    assert.equal(g.cleared,33);
    assert.ok(g.time>92);
    p.hp=1;
    hit(g,p,foes(g)[0].id);
    clearWave(g);
    assert.equal(g.reason,'survival');
    assert.equal(g.winner,'duck');
    assert.equal(g.cleared,33);
    assert.equal(p.respawn,0);
    assert.equal(g.active,p.id);
    const end=g.time;
    ticks(g,300);
    assert.equal(g.time,end);
  }
});

test('survival bests are isolated by map and model, tolerate invalid data and unavailable storage',()=>{
  const previous=globalThis.localStorage, store=new Map();
  try {
    globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    const g=open('survival','snow','swift');
    g.cleared=3;
    g.units[0].points=6;
    assert.deepEqual(saveRun(g),{cleared:3,kills:6});
    g.units[0].points=5;
    assert.equal(saveRun(g).kills,6);
    assert.equal(bestRun('bay','swift').cleared,0);
    assert.equal(bestRun('snow','heavy').cleared,0);
    assert.equal(store.size,1);
    for(const invalid of ['{','{"cleared":1,"kills":-2}','{"cleared":"3","kills":6}']){
      store.set([...store.keys()][0],invalid);
      assert.equal(bestRun('snow','swift').cleared,0);
    }
    globalThis.localStorage={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
    assert.equal(saveRun(g),null);
  } finally {
    if (previous===undefined) delete globalThis.localStorage;
    else globalThis.localStorage=previous;
  }
});
