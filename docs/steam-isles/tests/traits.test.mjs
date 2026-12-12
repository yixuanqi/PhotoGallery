import test from 'node:test';
import assert from 'node:assert/strict';
import {match,play,ready,step,clearHull} from '../bay/match.js';
import {sides,models} from '../bay/expedition.js';
import {assignment} from '../bay/brawl.js';
import {passable,bankMargin} from '../bay/tides.js';
import {driftTime,guardTime,leapTime,leafDelay} from '../bay/traits.js';

function ticks(g,n,cmd) {
  for(let i=0;i<n;i++) play(g,cmd);
}
function setup(team,model='standard',mode='brawl') {
  const g=match(team,123,mode,'bay',model);
  ticks(g,ready/step,{dash:true,echo:true});
  assert.equal(g.dashes,0);
  for(const u of g.units) u.think=100;
  return [g,g.units[g.active]];
}
function hit(g,u) {
  const owner=u.team==='duck'?3:0;
  g.orbs.push({owner,team:g.units[owner].team,x:u.x,z:u.z,dx:1,dz:0});
}

test('captains at equal distance choose the incoming wing on all four shores',()=>{
  for(const team of sides) {
    const [g,u]=setup(team);
    // Hill cover now breaks the symmetry of the old starting positions.
    // Place two equally visible rivals on either side of the home road.
    const opposing=g.units.filter(v=>v.team!==team);
    for(const [i,v] of opposing.slice(1,3).entries()) {
      const offset=(i?1:-1)*3;
      v.x=u.x*.85-offset*Math.sin(u.yaw);
      v.z=u.z*.85+offset*Math.cos(u.yaw);
      assert.ok(!g.blocks(u,v));
    }
    const {target}=assignment(g,u);
    assert.equal(target.id%3,1);
    assert.notEqual(target.team,u.team);
  }
});

test('duck glides through shallows at dry speed and steers independently of momentum and aim',()=>{
  const [g,p]=setup('duck');
  Object.assign(p,{x:7.5,z:7.5,yaw:0});
  play(g,{dash:true,mouseAim:1.9});
  assert.equal(p.drift,driftTime);
  assert.ok(Math.abs(p.x-7.5-17*step)<1e-6);
  ticks(g,12,{turn:1,mouseAim:1.9,dash:true});
  assert.ok(p.yaw>models.standard.turn*12*step && p.slideYaw>0 && p.slideYaw<p.yaw);
  assert.equal(p.aim,1.9);
  assert.equal(g.dashes,1);
  const heading=p.yaw;
  ticks(g,30);
  assert.equal(p.drift,0);
  assert.equal(p.yaw,heading);
  assert.equal(p.boost,0);
});

test('honey guard survives firing and absorbs one hit even when two arrive on the same tick',()=>{
  const [g,p]=setup('bear');
  let blocks=0;
  g.emit=event=>{if(event==='block')blocks++;};
  p.shield=1;
  play(g,{dash:true,forward:true});
  assert.equal(p.shield,0);
  assert.equal(p.guard,guardTime);
  assert.equal(g.shots,1);
  hit(g,p);hit(g,p);
  play(g);
  assert.equal(p.hp,90);
  assert.equal(p.guard,0);
  assert.equal(blocks,1);
  assert.equal(g.units[0].hits,1);
});

test('spawn protection takes precedence and the honey guard times out on the gameplay clock',()=>{
  const [g,p]=setup('bear');
  p.shield=.45;
  hit(g,p);
  play(g,{dash:true});
  assert.equal(p.guard,guardTime);
  ticks(g,Math.round(guardTime/step));
  assert.equal(p.guard,0);
  hit(g,p);play(g);
  assert.equal(p.hp,90);
});

test('rabbit vaults a moving ball, lands farther than a dash and is vulnerable at both ends',()=>{
  const [g,p]=setup('rabbit');
  const start=p.z;
  hit(g,p);play(g,{dash:true});
  assert.equal(p.hp,90);
  ticks(g,Math.round(leapTime/step/2));
  assert.ok(Math.abs(p.lift-1.5)<1e-5);
  hit(g,p);play(g);
  assert.equal(p.hp,90);
  assert.equal(g.orbs.length,1);
  ticks(g,12);
  assert.ok(start-p.z>4.9 && !p.lift && !p.boost);
  hit(g,p);play(g);
  assert.equal(p.hp,80);
});

test('each model can reverse with its team action but cannot bypass the river, tower or cooldown',()=>{
  for(const side of sides) for(const model of Object.keys(models)) {
    const [g,u]=setup(side,model);
    const start=Math.hypot(u.x,u.z);
    play(g,{dash:true,throttle:-1});
    assert.ok(Math.hypot(u.x,u.z)>start);
    assert.equal(u.dash,models[model].dash);
    const [h,v]=setup(side,model);
    h.ticks=(ready+40)/step;
    Object.assign(v,{x:10,z:10,yaw:-Math.PI*.75});
    for(let i=0;i<65;i++){
      play(h,{throttle:1,dash:true});
      assert.ok(passable(v.x,v.z,h.tide.deep,bankMargin(h.tide.deep)));
      assert.ok(Math.hypot(v.x,v.z)>13);
    }
    assert.equal(h.dashes,1);
    Object.assign(v,{x:5,z:0,yaw:Math.PI,dash:0});
    ticks(h,40,{throttle:1,dash:true});
    assert.ok(v.x>3 && clearHull(v.x,v.z,v.yaw,h.solids,h.bounds));
  }
});

test('a rabbit replay follows its original jump without granting the live driver a second leap',()=>{
  const [g,u]=setup('rabbit');
  play(g,{dash:true});
  ticks(g,59);
  play(g,{echo:true});
  ticks(g,12);
  assert.ok(g.echo.lift>1.4);
  assert.equal(u.lift,0);
  assert.equal(g.dashes,1);
});

test('squirrel replays at full strength on every model, other teams retain half strength',()=>{
  for(const team of sides) for(const model of Object.keys(models)) {
    const [g,u]=setup(team,model);
    const target=g.units[team==='duck'?3:0];
    Object.assign(u,{x:4,z:0,yaw:0});
    Object.assign(target,{x:9,z:0,yaw:0});
    play(g,{forward:true});
    ticks(g,59);
    const {power}=models[model];
    assert.equal(target.hp,target.maxHp-power);
    play(g,{echo:true});
    const boosted=team==='squirrel';
    assert.equal(!!g.echo.enhanced,boosted);
    assert.equal(g.echoCooldown,boosted?leafDelay:12);
    ticks(g,20);
    assert.equal(u.echoDamage,boosted?power:power/2);
    assert.equal(target.hp,target.maxHp-power-u.echoDamage);
    assert.equal(u.casts,1);
  }
});

test('a lost driver clears the active skill, tape and replay without refreshing the echo clock',()=>{
  for(const team of sides) {
    const [g,u]=setup(team);
    ticks(g,65);
    play(g,{echo:true,dash:true});
    assert.ok(g.echo);
    u.hp=10;
    hit(g,u);hit(g,u);
    play(g);
    assert.equal(u.hp,0);
    assert.equal(g.echo,null);
    assert.equal(g.tape.length,0);
    assert.equal(u.guard+u.drift+u.leap+u.lift,0);
    ticks(g,241);
    assert.equal(u.hp,u.maxHp);
    assert.ok(u.shield && g.echoCooldown>0 && !u.boost && !u.guard && !u.drift && !u.lift);
  }
});

test('AI uses all four specialties without triggering the player dash counter',()=>{
  const g=match('duck',123,'brawl');
  const seen=new Set();
  g.emit=(event,u)=>{
    if(event==='boost' && (u.guard || u.leap || u.drift)) seen.add(u.team);
    if(event==='echo' && u.enhanced) seen.add(u.team);
  };
  ticks(g,1650);
  assert.deepEqual(seen,new Set(sides));
  assert.equal(g.dashes,0);
});

test('classic, survival and head-to-head matches keep their original dash and echo rules',()=>{
  for(const mode of ['relay','castle','survival']) for(const team of ['duck','bear']){
    const [g,u]=setup(team,'standard',mode);
    play(g,{dash:true});
    assert.ok(!u.drift && !u.guard && !u.leap);
    assert.equal(u.boost,.19);
    ticks(g,59);
    play(g,{echo:true});
    assert.equal(g.echoCooldown,mode==='relay'?0:12);
    assert.ok(!g.echo?.enhanced);
  }
});
