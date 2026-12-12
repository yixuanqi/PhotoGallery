import assert from 'node:assert/strict';
import test from 'node:test';
import {match, play, ready, step} from '../bay/match.js';
import {sides} from '../bay/expedition.js';
import {beaconOpens, beaconRadius, captureSeconds, claim, deadline, inBeam,
  landfall, newBeacon, pointBeam, withdrawal} from '../bay/tides.js';
import {standings} from '../bay/brawl.js';

const car=(team,x,z=0)=>({team,x,z,hp:1});
function contest(chase=true) {
  const beacon=newBeacon(sides,0,chase);
  beacon.open=true;
  return {beacon,units:[car('duck',4),car('bear',-4)],bases:sides.map(team=>({team}))};
}
const tick=g=>claim(g,step,beaconOpens);

test('preview holds the seeded bearing for five seconds without awarding progress',()=>{
  for (let i=0;i<4;i++) {
    const g=contest(), b=g.beacon=newBeacon(sides,4+i);
    pointBeam(b,204.99);
    assert.ok(!b.preview);
    for (const t of [205,206.5,209.99]) {
      pointBeam(b,t);
      assert.ok(b.preview);
      assert.equal(b.angle,i*Math.PI/2);
      claim(g,step,t);
      assert.deepEqual(Object.values(b.scores),[0,0,0,0]);
    }
    for (const t of [0,3,6,9,12,24,120]) {
      pointBeam(b,beaconOpens+t);
      assert.ok(!b.preview);
      assert.ok(Math.abs(b.angle-(i+t/3)*Math.PI/2)<1e-10);
    }
  }
});

test('the 90 degree wedge wraps across east and includes both edges and the circle rim',()=>{
  for (const a of [0,2*Math.PI,-2*Math.PI,10*Math.PI]) {
    assert.ok(inBeam(car('duck',beaconRadius),a));
    assert.ok(!inBeam(car('duck',beaconRadius+.001),a));
    for (const sign of [-1,1]) {
      assert.ok(inBeam(car('duck',4,4*sign),a));
      assert.ok(!inBeam(car('duck',4,4.001*sign),a));
    }
  }
});

test('one lit team earns one quarter tick even with multiple drivers, shields, jumps and replays',()=>{
  const g=contest(), b=g.beacon;
  g.units[0].guard=1;
  g.units.push({...car('duck',3,2),lift:1},{...car('rabbit',5),hp:0},car('squirrel',7));
  g.echo=car('bear',4);
  g.botTapes=[{echo:car('squirrel',4)}];
  g.forts=[car('rabbit',4)];
  tick(g);
  assert.deepEqual([b.contested,b.team,b.litCount,b.scorer,b.rate],[true,null,1,'duck',.25]);
  assert.equal(b.scores.duck,step/4);
  assert.deepEqual(b.scores,b.lightScores);
  g.units[1].x=5;
  tick(g);
  assert.deepEqual([b.litCount,b.scorer,b.rate],[2,null,0]);
  b.angle=Math.PI;
  tick(g);
  assert.deepEqual([b.litCount,b.scorer,b.rate],[0,null,0]);
  assert.equal(b.scores.duck,step/4);
  g.units[1].hp=0;
  for (const angle of [0,Math.PI]) {
    b.angle=angle;
    tick(g);
    assert.deepEqual([b.scorer,b.rate],['duck',1]);
  }
  assert.equal(b.scores.duck,9/240);
  assert.equal(b.lightScores.duck,1/240);
  g.units=[];
  tick(g);
  assert.equal(b.scorer,null);
  assert.equal(b.scores.duck,9/240);
});

test('mixed gains finish on exactly 12 seconds, including the last fraction and deadline',()=>{
  for (const exclusive of [false,true]) {
    const g=contest(), b=g.beacon;
    g.units[1].hp=0;
    for (let n=0;n<captureSeconds/step-1;n++) tick(g);
    g.units[1].hp=1;
    for (let n=0;n<3;n++) tick(g);
    assert.equal(b.scores.duck,12-1/240);
    assert.ok(!g.winner);
    if (exclusive) g.units[1].hp=0;
    claim(g,step,deadline);
    assert.deepEqual([g.winner,g.reason,b.scores.duck],['duck','beacon',12]);
    assert.equal(b.lightScores.duck,(exclusive ? 3 : 4)/240);
  }
});

test('elimination takes priority over a last quarter tick and the time limit',()=>{
  const g=match('duck',4,'brawl');
  g.beacon.open=true;
  g.beacon.scores.duck=12-step/4;
  g.elapsed=deadline;
  g.ticks=(ready+deadline)/step;
  for (const base of g.bases) base.online=false;
  for (const u of g.units) u.hp=0;
  Object.assign(g.units[0],car('duck',4));
  standings(g,step);
  assert.deepEqual([g.winner,g.reason],['duck','eliminated']);
  assert.equal(g.beacon.scores.duck,12-step/4);
});

test('classic keeps the disputed clock frozen and does not enable a beam or crew at withdrawal',()=>{
  const g=contest(false);
  pointBeam(g.beacon,205);
  tick(g);
  assert.ok(!g.beacon.preview && g.beacon.contested && !g.beacon.scorer);
  assert.equal(g.beacon.scores.duck,0);
  const game=match('duck',4,'brawl','isles','standard','classic');
  game.ticks=(withdrawal+ready)/step-1;
  play(game,{order:1});
  assert.ok(game.finale && game.order==='auto' && !game.units.some(u=>u.duty));
});

test('chase can be ordered on landfall and toggled after withdrawal without switching drivers',()=>{
  const g=match('duck',4,'brawl');
  g.ticks=(landfall+ready)/step-2;
  play(g,{order:1});
  assert.equal(g.order,'attack');
  play(g,{order:3});
  assert.equal(g.order,'chase');
  assert.equal(g.units[0].duty,null);
  g.ticks=(withdrawal+ready)/step-1;
  play(g);
  assert.ok(g.finale && g.order==='chase');
  play(g,{order:1});
  assert.equal(g.order,'auto');
  play(g,{order:1});
  assert.equal(g.order,'chase');
  assert.equal(g.active,0);
});

test('practice advances only the island clock and never modifies the other three modes',()=>{
  const g=match('duck',4,'brawl','isles','standard','chase',true);
  assert.ok(g.beacon.preview && !g.beacon.open && g.converging);
  assert.equal(g.elapsed,205);
  assert.ok(g.forts.every(f=>f.hp===f.maxHp && Math.hypot(f.x,f.z)<7));
  assert.ok(!g.tape.length && g.units.every(u=>u.hp===u.maxHp));
  for (let n=0;n<(ready+5)/step;n++) play(g);
  assert.ok(g.beacon.open && !g.beacon.preview && g.time===ready+5);
  for (const mode of ['relay','castle','survival']) {
    const old=match('duck',4,mode,'bay','standard','chase',true);
    assert.ok(!old.beacon && !old.offset && !old.coordinated);
  }
});
