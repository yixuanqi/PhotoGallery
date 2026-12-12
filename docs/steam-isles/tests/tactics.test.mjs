import test from 'node:test';
import assert from 'node:assert/strict';
import { match, play, step, ready, teamStats, clearHull } from '../bay/match.js';
import { directive, jointAttack } from '../bay/tactics.js';

function ticks(g,n,cmd) {
  for (let i=0;i<n;i++) play(g,cmd);
}
function quiet(team='duck') {
  const g = match(team,123,'castle');
  ticks(g,ready/step);
  for (const u of g.units) u.think = 200;
  return g;
}
function orb(g,target,owner,echo=false) {
  g.orbs.push({owner,echo,team:g.units[owner].team,x:target.x,z:target.z,dx:1,dz:0});
}

test('no skills in countdown or relay, minimum recording is one second of play',()=>{
  const g=match('duck',2,'castle'), relay=match('bear',1,'relay');
  ticks(g,120,{echo:true,order:1});
  assert.equal(g.order,'auto');
  assert.equal(g.tape.length,0);
  ticks(g,60,{echo:true});
  assert.equal(g.echo,null);
  play(g,{echo:true});
  assert.equal(g.echo.duration,1);
  assert.equal(g.echoCooldown,12);
  ticks(relay,300,{echo:true,order:1});
  assert.equal(relay.order,'auto');
  assert.equal(relay.echo,null);
  assert.equal(relay.tape.length,0);
});

test('only the latest four seconds replay, independently of later driving and shooting',()=>{
  const g=quiet(),driver=g.units[0],frames=[];
  const shots=[];
  g.emit=(event,v)=>{if(event==='shoot' && v.echo) shots.push([v.dx,v.dz]);};
  for(let i=0;i<315;i++){
    const {x,z,yaw}=driver;
    const fired=g.shots;
    play(g,{turn:i%50<30?1:-1,throttle:1,mouseAim:i*.047,mouseFire:i%43===0});
    frames.push({x,z,yaw,aim:driver.aim,fired:g.shots>fired});
  }
  const count=g.shots;
  for(const [i,frame] of frames.slice(-240).entries()){
    play(g,{echo:i===0,throttle:-1,turn:-1,mouseAim:0});
    for(const key of ['x','z','yaw','aim','fired']) assert.equal(g.echo[key],frame[key]);
    assert.equal(g.echo.duration,4);
    assert.ok(g.echo.trail.length<=36);
  }
  assert.equal(g.shots,count);
  assert.equal(driver.casts,1);
  assert.ok(shots.length>0);
  assert.deepEqual(shots,frames.slice(-240).filter(f=>f.fired).map(f=>[Math.cos(f.aim),Math.sin(f.aim)]));
  play(g,{echo:true});
  assert.equal(g.echo,null);
  ticks(g,479);
  assert.ok(g.echoCooldown>0);
  play(g,{echo:true});
  assert.equal(driver.casts,2);
});

test('an actual replay shot deals half damage, belongs to its driver and adds no vehicle',()=>{
  const g=quiet(),enemy=g.units[3],player=g.units[0];
  enemy.x=-2;
  play(g,{fireX:1});
  ticks(g,59);
  assert.equal(enemy.hp,90);
  play(g,{echo:true});
  assert.equal(g.orbs[0].echo,true);
  ticks(g,35);
  assert.equal(enemy.hp,85);
  assert.equal(player.echoDamage,5);
  assert.equal(player.hits,2);
  assert.equal(g.shots,1);
  assert.equal(g.units.length,6);
  assert.deepEqual(teamStats(g,'duck'),{alive:3,hp:300});
});

test('echo shots respect cover, spawn protection, friendly vehicles and remaining fort HP',()=>{
  const g=quiet('bear'),p=g.units[3],enemy=g.units[0],home=g.forts[0];
  enemy.shield=1;
  orb(g,enemy,3,true);
  orb(g,g.units[4],3,true);
  orb(g,g.solids[0],3,true);
  play(g);
  assert.equal(enemy.hp,100);
  assert.equal(g.units[4].hp,100);
  assert.equal(g.orbs.length,1);
  assert.equal(p.echoDamage,0);
  home.hp=15;
  orb(g,home,3,true);
  play(g);
  assert.equal(home.hp,10);
  assert.equal(p.echoDamage,5);
  assert.equal(p.siege,5);
  home.hp=5;
  orb(g,home,3);
  play(g);
  assert.equal(home.hp,0);
  assert.equal(p.siege,10);
  assert.equal(p.echoDamage,5);
});

test('losing the driver ends the echo, clears the route and preserves cooldown on revival or handoff',()=>{
  for (const handoff of [false,true]) {
    const g=quiet(),p=g.units[g.active];
    ticks(g,120);
    play(g,{echo:true});
    assert.ok(g.echo);
    p.hp=10;
    if (handoff) g.forts[0].hp=0;
    orb(g,p,3);
    play(g);
    assert.equal(g.echo,null);
    assert.equal(g.tape.length,0);
    assert.equal(g.replay.length,0);
    if (handoff) assert.notEqual(g.active,p.id);
    else {
      ticks(g,240,{echo:true});
      assert.equal(p.returns,1);
      assert.equal(g.tape.length,0);
    }
    ticks(g,90);
    play(g,{echo:true});
    assert.ok(g.echoCooldown>0 && !g.echo);
  }
});

test('both sides can recall two defenders, keep their own controls and skip a lost home',()=>{
  for(const team of ['duck','bear']){
    const g=quiet(team),p=g.units[g.active],home=g.forts.find(f=>f.team===team);
    const allies=g.units.filter(u=>u!==p && u.team===team);
    const opponents=g.units.filter(u=>u.team!==team);
    play(g,{order:1,mouseAim:1.53});
    assert.equal(p.aim,1.53);
    assert.equal(p.task,'auto');
    assert.ok(opponents.every(u=>u.task==='auto'));
    assert.ok(allies.every(u=>u.task==='attack'));
    ticks(g,300);
    const gap=u=>Math.hypot(u.x-home.x,u.z-home.z);
    const out=allies.map(gap);
    play(g,{order:1});
    assert.ok(allies.every(u=>u.task==='defend'));
    ticks(g,430);
    assert.ok(allies.every((u,i)=>gap(u)<out[i] && gap(u)<9));
    home.hp=10;
    orb(g,home,opponents[0].id);
    play(g);
    assert.equal(g.order,'auto');
    assert.ok(allies.every(u=>u.task==='auto'));
    play(g,{order:1});
    assert.equal(g.order,'attack');
    play(g,{order:1});
    assert.equal(g.order,'auto');
  }
});

test('an attacking replay across midfield redirects allies with a clear path to the enemy castle',()=>{
  for (const team of ['duck','bear']){
    const g=quiet(team),p=g.units[g.active],sign=team==='duck'?1:-1;
    const wing=g.units[p.id+1],fort=g.forts.find(f=>f.team!==team);
    const enemy=g.units.find(u=>u.team!==team);
    Object.assign(p,{x:sign*1.5,z:8});
    ticks(g,70);
    Object.assign(wing,{x:sign*3,z:0});
    Object.assign(enemy,{x:sign*4,z:-3.6});
    play(g,{order:1});
    assert.equal(directive(g,wing,()=>false).target,enemy);
    play(g,{echo:true});
    assert.ok(jointAttack(g));
    assert.equal(directive(g,wing,()=>false).target,fort);
    assert.equal(directive(g,wing,(_,v)=>v===fort).target,enemy);
    ticks(g,71);
    assert.ok(!jointAttack(g));
    fort.hp=0;
    enemy.hp=10;
    assert.equal(directive(g,wing,()=>false).target,enemy);
  }
});

test('full matches with repeated orders and replays finish without hull overlap or leaked replay state',()=>{
  for(const team of ['duck','bear']) for(const seed of [123,95,761]){
    const g=match(team,seed,'castle');
    for(let t=0;t<5520 && !g.winner;t++){
      play(g,{throttle:t%350<280?1:-1,turn:t%170<54?1:0,
        mouseAim:Math.sin(t*.021)*Math.PI,mouseFire:true,order:+(t%680===210),echo:t%760===412});
      for(const u of g.units) if(u.hp) assert.ok(clearHull(u.x,u.z,u.yaw,g.solids));
      assert.ok(g.tape.length<=240);
    }
    assert.ok(g.winner);
    assert.equal(g.echo,null);
    assert.equal(g.tape.length,0);
    assert.ok(g.units.some(u=>u.casts>0));
  }
});
