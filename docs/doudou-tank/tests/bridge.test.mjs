import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, whistle, recover } from '../src/simulation.js';

export function drive(game, seconds, x=0, z=0) {
  for (let i=0;i<Math.round(seconds*120);i++) step(game,x,z);
}
export function park(game, x) {
  const sign = Math.sign(x-game.player.x);
  for(let i=0;i<720 && sign*(x-game.player.x)>.42;i++) step(game,sign,0);
  drive(game,1);
  assert.ok(Math.abs(game.player.x-x)<.55,game.player.x+' vs '+x);
  assert.equal(game.player.speed,0);
}
test('neither the unloaded deck, a whistle nor driving straight through solves it',()=>{
  const g=createGame(2);
  whistle(g);
  drive(g,4);
  assert.ok(g.ducks.every(d=>d.x<-6.5));
  drive(g,7,1);
  drive(g,8);
  assert.ok(!g.won && g.ducks.some(d=>d.x<-6.5));
  recover(g);
  assert.equal(g.player.x,g.level.start);
});
test('lever changes sign, refuge stays safe and both stops give a complete crossing',()=>{
  const g=createGame(2);
  park(g,-4.5);
  assert.ok(g.tilt>.93);
  drive(g,6);
  assert.equal(g.checkpoint,1);
  park(g,0);
  drive(g,6);
  assert.ok(g.ducks.every(d=>Math.abs(d.x)<1.6 && d.waiting));
  recover(g);
  assert.equal(g.player.x,0);
  park(g,4.6);
  assert.ok(g.tilt<-.93);
  drive(g,8);
  assert.ok(g.won);
});
