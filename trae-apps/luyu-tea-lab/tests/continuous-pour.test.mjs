import assert from 'node:assert/strict';
import test from 'node:test';
import { BrewEngine } from '../shared/brew-v46.js';

const make = () => {
  const b = new BrewEngine('keemun', 'spring');
  b.kettleTemp = 100;
  b.kettleOnStove = false;
  b.addTea(2.2);
  return b;
};

test('T03 / 115 ml mixed temperature is invariant to sub-ml steps', () => {
  for (const warmed of [false, true]) {
    const base = make();
    base.cupWarmed = warmed;
    base.addWater(115);
    for (const n of [30,60,115,120,165,230,300]) {
      const b = make();
      b.cupWarmed = warmed;
      for (let i = 0; i < n; i++) b.addWater(115 / n);
      assert.ok(Math.abs(base.cupTemp - b.evaluate().initTemp) < 1e-8, 'steps: ' + n);
      assert.ok(Math.abs(base.cupTemp - b.cupTemp) < 1e-8);
    }
  }
});

test('T03 / continuous kettle pour freezes on stop, cool-down and top-up cannot rewrite it', () => {
  const temps = [];
  for (const n of [60,120,165,230]) {
    const b = make();
    for (let i = 0; i < n; i++) {
      b.step(2 / n);
      b.addWater(115 / n, 0.3, 'wall', true);
    }
    const last = b.cupTemp;
    temps.push(last);
    assert.equal(b.evaluate().initTemp, last);
    b.endWaterPour();
    for (let i = 0; i < 50; i++) b.step(0.05);
    assert.ok(b.cupTemp < last);
    b.addWater(35);
    b.endWaterPour();
    b.pourToTasting(55);
    const record = b.finishTastingPour();
    assert.equal(record.initTemp, last);
    assert.equal(b.finishTastingPour(), null);
  }
  assert.ok(Math.max(...temps) - Math.min(...temps) < 0.02);
});

test('T07 / rinsing and second steep capture a fresh value, preserving the previous note', () => {
  const b = make();
  b.addWater(35);
  b.step(0.05);
  assert.ok(b.rinseTea());
  b.kettleTemp = 95;
  b.addWater(0.6);
  b.addWater(100);
  const first = b.cupTemp;
  assert.equal(b.evaluate().initTemp, first);
  b.step(0.05);
  b.pourToTasting(60);
  const saved = b.finishTastingPour();
  b.startNextSteep(false);
  b.kettleTemp = 80;
  b.addWater(0.5);
  b.addWater(80);
  assert.equal(b.evaluate().initTemp, b.cupTemp);
  assert.notEqual(first, b.cupTemp);
  assert.equal(saved.initTemp, first);
  assert.equal(b.tastingSnapshot.initTemp, first);
});
