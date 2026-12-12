import test from 'node:test';
import assert from 'node:assert/strict';
import { newTrial, step, retry, advance, pressed, dt } from '../src/sim.js';
import { readRecord, finish } from '../src/storage.js';

function run(g, n, cmd = {}) {
  for (let i=0; i<n; i++) step(g,cmd);
}

test('steering release retains a diagonal even while aiming backward', () => {
  const g=newTrial();
  run(g,42,{drive:1,turn:-1});
  const {yaw,x,z}=g.p;
  run(g,165,{drive:1,aim:Math.PI,fire:true});
  assert.ok(g.p.x>x && g.p.z<z && yaw<-.4);
  assert.equal(g.p.yaw,yaw);
  assert.equal(g.p.aim,Math.PI);
  run(g,405,{drive:-1});
  assert.ok(g.p.x<x && g.p.z>z);
});
test('visible bollards and quay edges block boosts, no pressure from wheel spin', () => {
  const g=newTrial();
  g.p.x=-11; g.p.z=-4;
  step(g,{boost:true}); run(g,120,{drive:1});
  assert.ok(g.p.x < -9.8 && g.p.x > -10.5);
  Object.assign(g.p,{x:-14.5,z:0,yaw:Math.PI,pressure:2});
  run(g,200,{drive:1});
  assert.ok(g.p.x>=-14.5);
  assert.equal(g.p.pressure,2);
});
test('stationary echo holds the first plate as the player drives away', () => {
  const g=newTrial();g.p.x=-6;
  step(g,{echo:true,drive:1});run(g,238,{drive:1});
  assert.equal(g.stage,0);
  assert.equal(g.p.pressure,2);
  assert.equal(g.p.yaw,0);
  step(g,{drive:1});
  assert.equal(g.stage,1);assert.equal(g.foes.length,2);
});
test('timers reset on interrupted contact, stationary approach opens double plate', () => {
  const g=newTrial();advance(g,2);g.p.x=1;
  step(g,{echo:true});run(g,138,{drive:1});run(g,75);
  assert.equal(g.stage,3);
  assert.equal(g.foes[0].kind,'boss');
  assert.ok(pressed(g.p,4,0));
});
test('replay requires history, costs two, can solve paired weights and cannot stack', () => {
  const g=newTrial();advance(g,2);
  g.p.x=1;g.mode='replay';
  step(g,{echo:true});
  assert.equal(g.ghost,null);assert.equal(g.p.pressure,3);
  run(g,360);run(g,145,{drive:1});run(g,47);
  step(g,{echo:true});
  assert.equal(g.ghost.x,1);assert.equal(g.p.pressure,1);
  run(g,58,{echo:true});
  assert.equal(g.stage,2);
  step(g,{});assert.equal(g.stage,3);
});
test('wave preview precedes damage, invulnerability and checkpoints reset correctly', () => {
  const g=newTrial();g.p.x=4;advance(g,3);
  run(g,90);assert.ok(g.zones.length>0);assert.equal(g.p.hp,100);
  run(g,270);assert.ok(g.p.hp<100);
  run(g,120*90);
  assert.equal(g.outcome,'down');
  const time=g.ticks;
  retry(g);assert.equal(g.p.hp,100);assert.equal(g.ticks,time);
  assert.equal(g.stage,3);assert.equal(g.foes.length,1);assert.equal(g.zones.length,0);
  assert.equal(g.ghost,null);assert.equal(g.history.length,0);
});
test('keyboard-only route from departure to completed trial via real inputs',()=>{
  const g=newTrial();
  run(g,192,{drive:1});run(g,310);
  assert.equal(g.stage,1);
  for(let i=0;i<1800&&g.stage===1;i++)step(g,{drive:g.p.x<-.7?1:0,fire:true});
  assert.equal(g.stage,2);
  while(g.p.x<.55&&g.ticks<3000)step(g,{drive:1});
  run(g,80);assert.ok(pressed(g.p,1,0));
  step(g,{echo:true});
  run(g,149,{drive:1});run(g,140);
  assert.equal(g.stage,3);
  run(g,70,{fire:true});
  step(g,{echo:true,fire:true});
  run(g,7000,{fire:true});
  assert.equal(g.outcome,'won');assert.ok(g.ticks*dt<110);
});
test('the boss punishes stationary fire but can be beaten by steering without echoes',()=>{
  for(const evade of [false,true]){
    const g=newTrial();g.p.x=4;advance(g,3);
    for(let i=0;i<4400&&!g.outcome;i++){
      const n=i%1200;
      const turn=evade&&i<72?-1:0;
      const drive=evade&&n>361&&n<520?(i<1200||i>=2400?1:-1):0;
      step(g,{fire:true,turn,drive});
    }
    assert.equal(g.outcome,evade?'won':'down');
  }
});

test('record is isolated, malformed and unavailable storage are safe',()=>{
  const m=new Map(),s={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
  finish(80,s);finish(100,s);assert.equal(readRecord(s),80);
  finish(40,s);assert.equal(readRecord(s),40);assert.equal(m.size,1);
  assert.equal(m.has('doudou.journey.v1'),false);
  assert.equal(readRecord({getItem:()=>'{'}),null);
  assert.equal(finish(10,{setItem:()=>{throw Error()}}),false);
});
