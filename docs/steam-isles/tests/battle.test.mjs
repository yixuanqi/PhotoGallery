import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { match, play, cover, teamStats, step, clearHull } from '../bay/match.js';

function ticks(g,n,cmd={}){
  for(let i=0;i<n;i++)play(g,cmd);
}
function start(team='duck') {
  const g=match(team);
  ticks(g,120);
  return g;
}

test('two rosters, keyboard driver, 2 s countdown, zero old quest state',()=>{
  for(const team of ['duck','bear']){
    const g=match(team);
    assert.equal(g.units.length,6);
    assert.equal(g.units[g.active].team,team);
    assert.deepEqual(teamStats(g,team),{alive:3,hp:300});
    const x=g.units[g.active].x;
    ticks(g,120,{throttle:1,fireX:1});
    assert.equal(x,g.units[g.active].x);
    assert.equal(g.shots,0);
    assert.equal(g.time,2);
  }
});

test('diagonal manual fire does not change the direction of travel',()=>{
  const g=start(),p=g.units[0];
  ticks(g,15,{turn:-1,throttle:1});
  const yaw=p.yaw,x=p.x,z=p.z;
  ticks(g,35,{throttle:1,fireX:-1,fireZ:1});
  assert.equal(p.yaw,yaw);
  assert.ok(p.x>x && p.z<z);
  assert.equal(p.aim,3*Math.PI/4);
  assert.equal(g.shots,2);
  ticks(g,60,{throttle:-1});
  assert.ok(p.speed<0);
  assert.equal(g.shots,2);
});

test('dash cannot skip scenery, can reverse and respects cooldown',()=>{
  const g=start(),p=g.units[0];
  Object.assign(p,{x:-9,z:-4.25});
  ticks(g,25,{dash:true,throttle:1});
  assert.equal(g.dashes,1);
  assert.ok(clearHull(p.x,p.z,p.yaw));
  assert.ok(p.x<=-5.7-1.45-1.4);
  const blocked=p.x;
  ticks(g,40,{throttle:-1});
  assert.ok(p.x<blocked);
  const b=start('bear'),q=b.units[b.active],x=q.x;
  ticks(b,12,{dash:true,throttle:-1});
  assert.ok(q.x>x+1.6);
});

test('same team is safe, terrain stops the ball, open lane can score',()=>{
  const g=start(), p=g.units[0];
  for(const unit of g.units)unit.think=120;
  const foe=g.units[3],pal=g.units[1];
  Object.assign(p,{x:-10,z:-4.25});
  Object.assign(foe,{x:-1,z:-4.25});
  play(g,{fireX:1});ticks(g,40);
  assert.equal(foe.hp,100);
  assert.ok(!g.orbs.some(b=>b.owner===p.id));
  Object.assign(p,{x:-10,z:0});
  Object.assign(foe,{x:-1,z:0});
  Object.assign(pal,{x:-6,z:0});
  play(g,{fireX:1});ticks(g,35);
  assert.equal(pal.hp,100);
  assert.ok(foe.hp<100);
});

test('a knocked out driver takes over a living teammate, no extra lives',()=>{
  const g=start();g.units[0].hp=0;play(g,{});
  assert.equal(g.units[g.active].team,'duck');assert.notEqual(g.active,0);
  g.units[1].hp=g.units[2].hp=0;play(g,{});
  assert.equal(g.winner,'bear');
  const t=g.time;ticks(g,90);assert.equal(g.time,t);
});

test('time limit resolves by remaining vehicles, then condition, then draw',()=>{
  for(const [hp,expected] of [[[1,1,1,100,100,0],'duck'],[[99,100,100,100,100,100],'bear'],[[100,100,100,100,100,100],'draw']]){
    const g=start();
    g.units.forEach((v,i)=>{v.hp=hp[i];});
    g.ticks=77/step-1;play(g,{});
    assert.equal(g.winner,expected);
  }
});

test('AI team match is reproducible with varied seeds and no shoreline escape',()=>{
  const duel=(seed,team)=>{
    const g=match(team,seed);
    let action=0;
    for(let t=0;t<4700&&!g.winner;t++){
      play(g,{throttle:t%210<120?1:-1,turn:t%310<95?.7:0,fireX:team==='duck'?1:-1,dash:t%220===0});
      if(t%12===0){
        for(const v of g.units){
          assert.ok(clearHull(v.x,v.z,v.yaw),JSON.stringify([t,v.id,v.x,v.z,v.yaw]));
          assert.ok(v.hp>=0&&v.hp<=100);
          if(v.id!==g.active&&v.shot>0)action++;
        }
      }
    }
    assert.ok(g.winner);assert.ok(action>0);
    return [g.winner,g.ticks,g.units.map(v=>[v.hp,v.points])];
  };
  assert.equal(cover.length,4);
  for(const seed of [1,11,53])for(const team of ['duck','bear']){
    assert.deepEqual(duel(seed,team),duel(seed,team));
  }
});

test('pivot at the shore without snapping, then drive away and fire forward',()=>{
  const g=start(),p=g.units[0];
  for (const unit of g.units) unit.think=120;
  Object.assign(p,{x:-17,z:1,yaw:Math.PI/2});
  for (let i=0;i<34;i++) {
    play(g,{turn:-1});
    assert.ok(clearHull(p.x,p.z,p.yaw));
  }
  const x=p.x;
  assert.ok(Math.abs(p.yaw)<.04);
  ticks(g,17,{throttle:1,forward:true});
  assert.ok(p.x>x+.5);
  assert.equal(p.aim,p.yaw);
  assert.equal(g.shots,1);
});

test('relay chooses the healthiest remaining driver and preserves team wear',()=>{
  const g=start('bear');
  g.units[3].hp=0;
  g.units[4].hp=40;
  g.units[5].hp=70;
  play(g);
  assert.equal(g.active,5);
  assert.deepEqual(teamStats(g,'bear'),{alive:2,hp:110});
  g.units[5].hp=0;
  play(g);
  assert.equal(g.active,4);
  assert.equal(g.units[4].hp,40);
});

test('both last players can exit on one tick',()=>{
  const g=start();
  for (const u of g.units) {
    u.think=120;
    u.hp=u.id%3===0?10:0;
  }
  g.orbs=[{owner:0,team:'duck',x:10,z:0,dx:1,dz:0},
          {owner:3,team:'bear',x:-10,z:0,dx:-1,dz:0}];
  play(g);
  assert.equal(g.winner,'draw');
});

test('hover aims freely, a held mouse fires along the aim and keyboard fire takes priority',()=>{
  const g=start(),p=g.units[g.active];
  for (const u of g.units) u.think=120;
  const yaw = p.yaw;
  play(g,{mouseAim:.37});
  assert.equal(p.aim,.37);
  assert.equal(g.shots,0);
  play(g,{mouseAim:.37,mouseFire:true});
  const ball=g.orbs.find(b=>b.owner===p.id);
  assert.ok(Math.abs(Math.atan2(ball.dz,ball.dx)-.37)<1e-8);
  ticks(g,28,{mouseAim:0,mouseFire:true,throttle:1});
  assert.equal(p.aim,0);
  assert.equal(g.shots,2);
  play(g,{mouseAim:-1,fireZ:1});
  assert.equal(p.aim,Math.PI/2);
  play(g,{mouseAim:-1,forward:true});
  assert.equal(p.aim,yaw);
  ticks(g,40,{mouseAim:.7});
  assert.equal(p.yaw,yaw);
  assert.equal(g.shots,2);
});

test('the release loads a consistent set of input, simulation and view assets',()=>{
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const {version}=JSON.parse(read('package.json'));
  const index=read('index.html');
  assert.ok(index.includes('id="build">v'+version+'<'));
  for (const [source,asset] of [
    ['index.html','./bay/bay.css'],['index.html','./bay/main.js'],
    ['index.html','./bay/festival.css'],['bay/main.js','./festival.js'],['bay/view.js','./cup-art.js'],
    ['bay/festival.js','./cup.js'],['bay/festival.js','./album.js'],['bay/festival.js','./cup-art.js'],
    ['bay/album.js','./cup.js'],['bay/cup.js','./expedition.js'],
    ['bay/main.js','./weather.js'],['bay/view.js','../story/weather.js'],['bay/weather.js','./tides.js'],
    ['story/weather.js','../bay/tides.js'],['story/weather.js','../bay/ferry.js'],
    ['bay/match.js','./packs.js'],['bay/match.js','./terrain.js'],['bay/siege.js','./packs.js'],
    ['bay/main.js','./packs.js'],['bay/view.js','../story/pack-art.js'],['bay/brawl.js','./squad.js'],
    ['bay/radar.js','./packs.js'],['bay/radar.js','./terrain.js'],
    ['story/isles.js','../bay/terrain.js'],['story/isles.js','./terrain-art.js'],
    ['story/isles.js','../bay/expedition.js'],['story/weather.js','../bay/expedition.js'],
    ['bay/main.js','./view.js'],['bay/main.js','./match.js'],['bay/view.js','./match.js'],
    ['bay/view.js','./base.js'],['bay/view.js','./castle.js'],['bay/match.js','./siege.js'],
    ['bay/view.js','../story/meadow.js'],
    ['bay/view.js','../story/isles.js'],['story/isles.js','./meadow.js'],['bay/view.js','./radar.js'],
    ['story/isles.js','./tide-art.js'],['story/isles.js','./beacon.js'],
    ['story/tide-art.js','../bay/tides.js'],['story/beacon.js','../bay/tides.js'],
      ['story/isles.js','./ferry-art.js'],['story/ferry-art.js','../bay/ferry.js'],
      ...['main','match','view','radar','routes','brawl'].map(file=>['bay/'+file+'.js','./ferry.js']),
    ['bay/match.js','./routes.js'],['bay/routes.js','./expedition.js'],
    ...['main','view','brawl','siege','match','routes','radar'].map(file=>['bay/'+file+'.js','./tides.js']),
    ['bay/main.js','./brawl.js'],['bay/match.js','./brawl.js'],['bay/brawl.js','./siege.js'],
    ...['brawl','siege','radar','echo-art'].map(file=>['bay/'+file+'.js','./expedition.js']),
    ['bay/view.js','./echo-art.js'],['bay/match.js','./tactics.js'],['bay/main.js','./tactics.js'],
    ['bay/main.js','../src/audio.js'],
    ['story/meadow.js','./seasons.js'],['bay/view.js','./crew.js'],['bay/echo-art.js','./crew.js'],
    ['bay/crew.js','./carriage.js'],['bay/main.js','./survival.js'],['bay/match.js','./survival.js'],
    ['bay/survival.js','./tactics.js'],
    ...['main','match','view','crew','survival'].map(file=>['bay/'+file+'.js','./expedition.js']),
  ]) {
    assert.ok(read(source).includes(asset+'?v='+version),source+' must request '+asset+' at '+version);
  }
});

test('mouse can point during the countdown but cannot score a shot early',()=>{
  const g=match('bear');
  const p=g.units[g.active],cmd={mouseAim:-1.2,mouseFire:true};
  ticks(g,120,cmd);
  assert.equal(p.aim,cmd.mouseAim);
  assert.equal(g.shots,0);
  play(g,cmd);
  assert.equal(g.shots,1);
});

test('rolling follows forward and reverse travel, then stops at the bank even with throttle held',()=>{
  for (const mode of ['castle','relay']) {
    const g=match('duck',123,mode), p=g.units[g.active];
    for (const u of g.units) u.think=200;
    ticks(g,120,{throttle:1});
    assert.equal(g.rolling,0);
    ticks(g,22,{throttle:1});
    assert.ok(Math.abs(g.rolling-6.4)<.001);
    ticks(g,42,{throttle:-1});
    assert.ok(Math.abs(g.rolling-4.8)<.001);
    ticks(g,200,{throttle:-1});
    assert.ok(p.speed<0);
    assert.ok(g.rolling<.01);
    ticks(g,35,{turn:1});
    assert.equal(g.rolling,0);
  }
});

test('a disabled driver, the four-second wait and a respawn never play travel from the previous life',()=>{
  const g=match('duck',123,'castle'), p=g.units[g.active];
  for (const u of g.units) u.think=200;
  ticks(g,145,{throttle:1});
  assert.ok(g.rolling>0);
  p.hp=10;
  g.orbs.push({owner:3,team:'bear',x:p.x,z:p.z,dx:-1,dz:0});
  play(g,{throttle:1});
  assert.equal(p.hp,0);
  assert.equal(g.rolling,0);
  for(let i=0;i<240;i++){
    play(g);
    assert.equal(g.rolling,0);
  }
  assert.equal(p.returns,1);
  ticks(g,6,{throttle:1});
  assert.ok(g.rolling>0);
});
