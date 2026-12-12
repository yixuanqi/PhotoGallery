import test from 'node:test';
import assert from 'node:assert/strict';
import {weatherAt} from '../bay/weather.js';
import {match, play, ready, step} from '../bay/match.js';
import {tideAt, landfall, beaconOpens, previewTime, withdrawal, deadline} from '../bay/tides.js';

test('bright morning, amber sunset and lit bridgeheads by beacon preview',()=>{
  assert.deepEqual(weatherAt(0),{phase:'sun',name:'晴昼',night:0,sunset:0,rain:0,lamps:0});
  assert.equal(weatherAt(35).name,'阵雨');
  assert.equal(weatherAt(150).phase,'sunset');
  assert.equal(weatherAt(150).sunset,1);
  assert.equal(weatherAt(landfall).name,'夜雨');
  const dusk=weatherAt(beaconOpens-previewTime);
  assert.deepEqual(dusk,{phase:'night',name:'萤火夜',night:1,sunset:0,rain:0,lamps:1});
  assert.equal(weatherAt(260).name,'夜雨');
  assert.equal(weatherAt(withdrawal).name,'萤火夜');
});

test('showers follow the flood warning and end at the ebb, with no overtime storms',()=>{
  for (let i=0;i<4;i++) {
    const start=i*75;
    assert.equal(weatherAt(start+24).rain,0);
    assert.ok(weatherAt(start+27).rain>0);
    assert.equal(tideAt(start+27).deep,0);
    assert.equal(weatherAt(start+30).rain,1);
    assert.ok(weatherAt(start+50).rain>weatherAt(start+54).rain);
    assert.equal(weatherAt(start+55).rain,0);
    assert.ok(tideAt(start+55).deep>0);
  }
  for(let t=withdrawal;t<=deadline;t++) assert.equal(weatherAt(t).rain,0);
});

test('light and rain transitions are continuous at simulation speed and frame-independent',()=>{
  let prev=weatherAt(0);
  for(let i=1;i<=deadline/step;i++) {
    const t=i*step, current=weatherAt(t);
    for (const field of ['sunset','night','lamps','rain']) {
      assert.ok(current[field]>=0 && current[field]<=1);
      assert.ok(Math.abs(current[field]-prev[field])<.006);
    }
    prev=current;
  }
  const paused=weatherAt(192.25);
  weatherAt(330);
  assert.deepEqual(weatherAt(192.25),paused);
});

test('sampling the weather never advances AI, changes crossing access or adds a movement bonus',()=>{
  for (const map of ['isles','ferry']) {
    const a=match('duck',81,'brawl',map), b=match('duck',81,'brawl',map);
    a.ticks=b.ticks=(ready+25)/step;
    for (let i=0;i<12/step;i++) {
      const input={throttle:1,turn:i<15?1:0,dash:i===56};
      a.weather=weatherAt(a.elapsed);
      b.weather=null;
      play(a,input);
      play(b,input);
    }
    assert.deepEqual(a.units,b.units);
    assert.deepEqual(a.ferry,b.ferry);
    assert.deepEqual(a.tide,b.tide);
    assert.deepEqual(a.beacon,b.beacon);
  }
});
