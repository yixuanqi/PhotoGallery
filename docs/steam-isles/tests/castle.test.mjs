import test from 'node:test';
import assert from 'node:assert/strict';
import {match, play, clearHull, step, ready} from '../bay/match.js';

function advance(g,n,cmd={}) {
  for(let i=0;i<n;i++) play(g,cmd);
}
function opening(team='duck') {
  const g=match(team,123,'castle');
  advance(g,ready/step);
  for (const u of g.units) u.think=200;
  return g;
}
function hit(g,target,owner=3) {
  g.orbs.push({owner,team:g.units[owner].team,x:target.x,z:target.z,dx:1,dz:0});
}

test('two castles move only after countdown, camps stay in place, classic relay is isolated',()=>{
  const g=match('bear',4,'castle');
  assert.equal(g.duration,90);
  assert.equal(g.forts.length,2);
  const [a,b]=g.forts, z=[a.z,b.z];
  const camps=g.bases.map(p=>[p.x,p.z]);
  advance(g,120);
  assert.deepEqual([a.z,b.z],z);
  advance(g,60);
  assert.ok(Math.abs(a.z-z[0])>1 && Math.abs(b.z-z[1])>1);
  assert.deepEqual(g.bases.map(p=>[p.x,p.z]),camps);
  const classic=match('duck',123,'relay');
  assert.equal(classic.forts.length,0);
  assert.equal(classic.duration,75);
});

test('a driver waits four seconds, revives at camp, then loses protection on attack',()=>{
  const g=opening(),p=g.units[g.active];
  p.hp=10;
  hit(g,p);play(g);
  assert.equal(p.hp,0);
  assert.equal(p.respawn,4);
  advance(g,239,{forward:true,throttle:1,dash:true});
  assert.equal(g.shots,0);
  assert.equal(g.dashes,0);
  assert.equal(g.active,p.id);
  assert.equal(p.hp,0);
  play(g);
  assert.equal(p.returns,1);
  assert.ok(p.shield>1.95);
  assert.equal(p.hp,100);
  assert.equal(p.x,g.bases[0].x);
  hit(g,p);play(g);
  assert.equal(p.hp,100);
  play(g,{forward:true});
  assert.equal(p.shield,0);
  hit(g,p);play(g);
  assert.equal(p.hp,90);
});

test('simultaneous loss of all six vehicles is recoverable, with distinct spawn positions',()=>{
  const g=opening();
  for(const u of g.units) {u.hp=10;hit(g,u,u.team==='duck'?3:0);}
  play(g);
  assert.equal(g.winner,null);
  assert.ok(g.units.every(u=>!u.hp&&u.respawn===4));
  advance(g,240);
  assert.equal(new Set(g.units.map(u=>u.x+','+u.z)).size,6);
  assert.ok(g.units.every(u=>u.hp===100&&u.returns===1));
  for (const u of g.units) u.think=200;
  advance(g,121);
  assert.ok(g.units.every(u=>!u.shield));
});

test('only friendly online camps repair and continuous hits suppress repair',()=>{
  const g=opening(),u=g.units[0],v=g.units[3];
  Object.assign(u,{x:g.bases[0].x,z:0,hp:50});
  Object.assign(v,{x:g.bases[0].x,z:2.15,hp:50});
  advance(g,80);
  assert.ok(u.hp>50 && u.hp<=100);
  assert.equal(v.hp,50);
  hit(g,u);play(g);
  const hp=u.hp;
  advance(g,55);
  assert.equal(u.hp,hp);
  g.forts[0].hp=0;
  advance(g,180);
  assert.equal(u.hp,hp);
  assert.equal(g.bases[0].online,false);
});

test('enemy balls break the castle and interrupt pending returns, surviving drivers get a last stand',()=>{
  const g=opening(),castle=g.forts[0],p=g.units[0];
  hit(g,castle,0);play(g);
  assert.equal(castle.hp,castle.maxHp);
  p.hp=10;hit(g,p);play(g);
  assert.ok(p.respawn>0);
  castle.hp=10;hit(g,castle);play(g);
  assert.equal(castle.hp,0);
  assert.equal(g.units[3].siege,10);
  assert.equal(p.respawn,0);
  assert.notEqual(g.active,0);
  assert.equal(g.winner,null);
  advance(g,245);
  assert.equal(p.hp,0);
  g.units[1].hp=g.units[2].hp=0;
  play(g);
  assert.equal(g.winner,'bear');
});

test('collapse on the final respawn tick takes precedence, both teams can draw',()=>{
  const g=opening();
  for(const u of g.units){u.hp=0;u.respawn=step;}
  for(const f of g.forts){f.hp=10;hit(g,f,f.team==='duck'?3:0);}
  play(g);
  assert.equal(g.winner,'draw');
  assert.ok(g.units.every(u=>!u.hp&&!u.returns));
});

test('time compares castle, then drivers, then remaining vehicle health',()=>{
  for(const [a,b,hp,win] of [[20,10,0,'duck'],[10,10,0,'bear'],[10,10,90,'bear'],[10,10,100,'draw']]){
    const g=opening();
    g.ticks=(ready+g.duration)/step-1;
    g.forts[0].hp=a;g.forts[1].hp=b;g.units[1].hp=hp;
    play(g);
    assert.equal(g.winner,win);
  }
});

test('mobile collisions leave room to turn and never tow a stopped vehicle through the shore',()=>{
  const g=opening(),p=g.units[0],c=g.forts[0];
  Object.assign(p,{x:c.x,z:0});
  advance(g,240);
  assert.ok(clearHull(p.x,p.z,p.yaw,g.solids));
  const before=p.yaw;
  advance(g,90,{turn:1,throttle:1,dash:true});
  assert.notEqual(p.yaw,before);
  assert.ok(clearHull(p.x,p.z,p.yaw,g.solids));
});

test('castle balls fade at range, then real shots from the middle can hit a moving castle',()=>{
  const g=opening(),p=g.units[0],fort=g.forts[1];
  g.units[3].z=4;
  play(g,{fireX:1});
  advance(g,68);
  assert.equal(g.orbs.length,0);
  assert.equal(fort.hp,fort.maxHp);
  p.x=0;
  for(let i=0;i<130;i++) play(g,{mouseFire:true,mouseAim:Math.atan2(fort.z,fort.x)});
  assert.ok(fort.hp<fort.maxHp);
  assert.equal(fort.hp+p.siege,fort.maxHp);
});

test('both teams finish full matches without interpenetrating the moving bases or the coast',()=>{
  for(const seed of [123,16624,103])for(const side of ['duck','bear']){
    const g=match(side,seed,'castle');
    for(let t=0;t<5520 && !g.winner;t++){
      play(g,{throttle:t%390<280?1:-1,turn:t%147<45?.83:0,
        mouseAim:Math.sin(t*.01)*3.1,mouseFire:true,dash:t%180===0});
      for(const u of g.units){
        if(u.hp)assert.ok(clearHull(u.x,u.z,u.yaw,g.solids));
        assert.ok(u.respawn<=4 && u.respawn>=0);
      }
    }
    assert.ok(g.winner);
    assert.ok(g.units.some(u=>u.siege>0 && u.id!==g.active));
    assert.ok(g.units.some(u=>u.returns>0));
  }
});
