import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sides} from '../bay/expedition.js';
import {loadAlbum,saveAlbum,souvenir,unlocked} from '../bay/album.js';

function storage(t) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let value=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,
    value:{getItem:()=>value,setItem:(_,v)=>{ value=v; }}});
  t.after(()=>old ? Object.defineProperty(globalThis,'localStorage',old) : delete globalThis.localStorage);
}
const cup=rank=>({team:sides[rank-1],rounds:['ferry','isles','ferry'].map(mapId=>({
  mapId,result:{rows:sides.map((team,i)=>({team,points:[5,3,2,1][i]}))}
}))});

test('album rewards a finished series and keeps honours after older postcards expire',t=>{
  storage(t);
  const book=loadAlbum(), partial=cup(1);
  partial.rounds[2].result=null;
  assert.equal(souvenir(book,partial),undefined);
  assert.equal(book.played,0);
  assert.equal(souvenir(book,cup(4)),'finish');
  assert.equal(unlocked(book,'podium'),false);
  assert.equal(souvenir(book,cup(2)),'podium');
  assert.equal(unlocked(book,'champion'),false);
  assert.equal(souvenir(book,cup(1)),'champion');
  book.flag='champion';
  for (const rank of [3,4,2]) souvenir(book,cup(rank));
  assert.equal(saveAlbum(book),true);
  const saved=loadAlbum();
  assert.deepEqual(saved,book);
  assert.equal(saved.played,6);
  assert.equal(saved.best,1);
  assert.deepEqual(saved.cards.map(c=>c.rank),[2,4,3]);
  assert.deepEqual(saved.cards[0].points,[3,3,3]);
});

test('album ignores unknown or locked flags and malformed local postcards',t=>{
  storage(t);
  const book=loadAlbum();
  souvenir(book,cup(4));
  for (const flag of ['champion','__proto__','missing']) {
    saveAlbum({...book,flag});
    assert.deepEqual(loadAlbum(),book);
  }
  for (const patch of [{mapId:'constructor'},{team:'dragon'},{points:[1,2,99]},{rank:0}]) {
    saveAlbum({...book,cards:[{...book.cards[0],...patch}]});
    assert.equal(loadAlbum().played,0);
  }
});

test('album remains usable when storage is blocked',t=>{
  storage(t);
  Object.defineProperty(globalThis,'localStorage',{get(){throw Error('disabled');}});
  const book=loadAlbum();
  assert.equal(souvenir(book,cup(3)),'podium');
  assert.equal(saveAlbum(book),false);
  assert.equal(unlocked(book,'podium'),true);
});
