import assert from 'node:assert/strict';
import test from 'node:test';
import { BrewEngine, TEAS, AMBIENT_PRESETS } from '../shared/brew-v46.js';

// Reference outputs captured from the original, unmodified luyu-tea-lab-v4.6.html
// d4f96b3cd65775c0ed124791985fb4b5b2598cd9d20dbcd8e11bd55000baad0f.
// Fixed step, not wall-clock time. Preserve the original flavor and chemistry order.
const reference = [
  ['longjing','winter',79.27173913043478,[78,75,48,46,16,17],[82,16,18,46]],
  ['longjing','spring',80.56521739130434,[84,79,56,50,18,19],[89,18,20,53]],
  ['longjing','summer',81.8586956521739,[89,82,63,55,21,22],[94,21,24,60]],
  ['keemun','winter',79.27173913043478,[31,41,34,26,19,12],[32,12,21,32]],
  ['keemun','spring',80.56521739130434,[35,44,37,29,21,13],[37,13,24,36]],
  ['keemun','summer',81.8586956521739,[40,48,42,33,24,14],[43,14,27,40]],
  ['jasmine','winter',79.27173913043478,[55,59,61,34,14,12],[58,11,15,58]],
  ['jasmine','spring',80.56521739130434,[62,64,70,38,16,13],[66,13,18,66]],
  ['jasmine','summer',81.8586956521739,[68,68,79,43,18,15],[72,15,20,76]],
];

function steep(brew, seconds = 20) {
  for (let i = 0; i < seconds * 20; i++) brew.step(0.05);
}

function makeBrew(teaId = 'longjing', ambientKey = 'spring') {
  const brew = new BrewEngine(teaId, ambientKey);
  brew.kettleTemp = 97;
  brew.addTea(3);
  brew.addWater(150);
  steep(brew);
  return brew;
}

for (const [teaId, ambientKey, temp, flavors, chems] of reference) {
  test('T03–04 v4.6 / ' + teaId + ' / ' + ambientKey + ' / 20 s', () => {
    const brew = makeBrew(teaId, ambientKey);
    assert.equal(brew.pourToTasting(75), 75);
    const record = brew.finishTastingPour();
    const note = brew.tastingSnapshot;
    assert.equal(note.teaName, TEAS[teaId].name);
    assert.equal(note.ambientLabel, AMBIENT_PRESETS[ambientKey].label);
    assert.equal(record.teaId, teaId);
    assert.equal(record.ambientKey, ambientKey);
    assert.equal(record.modelVersion, '4.6');
    assert.equal(record.steepSec, 20);
    assert.equal(record.steepIndex, 1);
    assert.equal(record.methodOrder, 'lower');
    assert.equal(record.grams, 3);
    assert.equal(record.totalMl, 150);
    assert.ok(Math.abs(record.initTemp - temp) < 1e-9);
    assert.deepEqual(record.flavors.map(item => item.val), flavors);
    assert.deepEqual(note.chems.map(item => item.val), chems);
    assert.deepEqual(record.flavors, note.flavors.map(({label,val}) => ({label,val})));
  });
}

test('T05 preview, pure water, rinsing and tea drained onto a pet cannot produce records', () => {
  const brew = new BrewEngine();
  brew.evaluate();
  brew.addKettleWaterToTasting(40);
  brew.addWater(60);
  brew.pourToTasting(30);
  assert.equal(brew.finishTastingPour(), null);
  brew.drainTastingCup(70);
  brew.addTea(3);
  steep(brew, 5);
  assert.equal(brew.drainCupWater(30).event, 'rinsed');
  brew.addWater(160);
  steep(brew, 10);
  brew.drainCupWater(20);
  brew.evaluate();
  assert.equal(brew.tastingSnapshot, null);
  assert.equal(brew.finishTastingPour(), null);
  assert.equal(brew.pourToTasting(0), 0);
  assert.equal(brew.finishTastingPour(), null);
  brew.pourToTasting(55);
  assert.equal(brew.finishTastingPour().rinsed, true);
});

test('T06 one immutable snapshot from the last actual transfer across 80 frames', () => {
  const brew = makeBrew('keemun');
  for (let frame = 0; frame < 80; frame++) {
    brew.step(0.05);
    brew.pourToTasting(0.75);
  }
  const report = brew.tastingSnapshot;
  steep(brew, 6);
  brew.setAmbient('summer');
  const saved = brew.finishTastingPour();
  assert.equal(saved.steepSec, 24);
  assert.equal(saved.ambientKey, 'spring');
  assert.equal(saved.steepSec, report.steepSec);
  assert.equal(saved.initTemp, report.initTemp);
  assert.ok(Object.isFrozen(saved) && Object.isFrozen(saved.flavors) && Object.isFrozen(saved.flavors[0]));
  for (let i = 0; i < 3; i++) {
    brew.evaluate();
    assert.equal(brew.finishTastingPour(), null);
  }
  brew.pourToTasting(15);
  const another = brew.finishTastingPour();
  assert.notEqual(another.eventId, saved.eventId);
  assert.equal(another.brewId, saved.brewId);
});

for (const clear of [false, true]) {
  test('T07 next steep, clearTasting=' + clear + ', and subsequent new tea', () => {
    const brew = makeBrew('jasmine');
    brew.pourToTasting(80);
    const first = brew.finishTastingPour();
    brew.startNextSteep(clear);
    assert.equal(brew.tastingSnapshot?.steepIndex ?? null, clear ? null : 1);
    assert.equal(brew.finishTastingPour(), null);
    brew.addWater(130);
    steep(brew);
    brew.pourToTasting(1.5);
    const second = brew.finishTastingPour();
    assert.equal(second.brewId, first.brewId);
    assert.notEqual(second.eventId, first.eventId);
    assert.equal(second.steepIndex, 2);
    assert.equal(brew.tastingSnapshot.steepIndex, 2);
    brew.clearTea();
    assert.equal(brew.steepIndex, 1);
    assert.equal(brew.finishTastingPour(), null);
    assert.equal(brew.tastingSnapshot, null);
    assert.notEqual(brew.brewId, first.brewId);
    brew.switchTea('longjing');
    assert.equal(brew.teaId, 'longjing');
  });
}

test('T07 trailing pour physically drains to tray, preserving the original steep number', () => {
  const brew = makeBrew();
  steep(brew, 14);
  brew.pourToTasting(60);
  assert.equal(brew.drainCupWater(90).event, 'nextSteep');
  assert.equal(brew.steepIndex, 2);
  assert.equal(brew.finishTastingPour().steepIndex, 1);
  assert.equal(brew.finishTastingPour(), null);
});

test('T03 upper and middle infusion preserve mixed temperature at tea addition', () => {
  for (const method of ['upper', 'middle']) {
    const brew = new BrewEngine();
    brew.kettleTemp = 94;
    brew.addWater(method === 'upper' ? 150 : 65);
    brew.addTea(3);
    steep(brew, 0.05);
    const initial = brew.cupTemp;
    if (method === 'middle') brew.addWater(85);
    steep(brew, 24);
    brew.pourToTasting(35);
    const saved = brew.finishTastingPour();
    assert.equal(saved.methodOrder, method);
    assert.equal(saved.initTemp, initial);
  }
});
