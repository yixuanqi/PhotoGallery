const assert=require('node:assert/strict');
const path=require('node:path');
const {run}=require('./browser.cjs');

run(async ({browser,url,evidence})=>{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[], key=page.keyboard, target=new URL(url);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url());});
  target.searchParams.set('inspect','');
  target.searchParams.set('seed','1');
  target.searchParams.set('map','ferry');
  // Advance the release game via its RAF loop, without altering any units.
  await page.addInitScript(()=>{
    let id=0, t=performance.now();
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=n=>pending.delete(n);
    window.runFerry=n=>{
      while(n-->0) {
        t+=100;
        for (const [i,cb] of [...pending]) if (pending.delete(i)) cb(t);
      }
      return window.bayState();
    };
  });
  const frames=(n=1)=>page.evaluate(n=>window.runFerry(n),n);
  const press=async (...keys)=>{for (const k of keys) await key.press(k);return frames();};
  const click=async what=>{
    const b=await page.locator('[data-pick='+what+']').boundingBox();
    await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
    return frames();
  };
  const snap=name=>page.screenshot({path:path.join(evidence,'ferry-'+name+'.png')});
  async function enter() {
    await page.goto(target.href);
    await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:50});
    return frames(2);
  }
  const home=await enter();
  assert.equal(home.mapId,'ferry');
  assert.equal(home.renderedMap,'ferry');
  assert.equal(await page.locator('#island-name').textContent(),'风车渡口');
  await snap('title');
  assert.equal((await press('c')).renderedMap,'isles');
  assert.equal((await click('island')).mapId,'ferry');
  assert.equal((await press('z')).rule,'classic');
  assert.equal((await press('z')).rule,'chase');
  for (const [width,height] of [[390,844],[844,390],[1366,768],[1440,900]]) {
    await page.setViewportSize({width,height});
    await frames(2);
    const layout=await page.evaluate(()=>{
      const box=document.querySelector('.launch').getBoundingClientRect();
      return box.left>=0 && box.right<=innerWidth && box.bottom<=innerHeight &&
        [...document.querySelectorAll('.badge small')].every(el=>el.getBoundingClientRect().bottom<=box.top);
    });
    if (width!==1440) await snap('title-'+width);
    assert.ok(layout,'Selection overlaps at '+width+'x'+height);
  }
  await press('Enter');
  const start=await frames(19);
  assert.ok(start.time===2 && start.units.length===12 && start.ferry && start.minimap);
  assert.deepEqual(start.renderedDecks,[0,2]);
  assert.equal(start.cover.filter(r=>r.kind==='mill').length,4);
  await snap('spawn');
  // Drive from the duck team's quay, turn onto the NE span and stop.
  await key.down('d');
  await frames(5);
  await key.up('d');
  await key.down('w');
  await frames(18);
  await key.down('a');
  await frames(2);
  await key.up('a');
  const crossing=await frames(5);
  await key.up('w');
  assert.equal(crossing.elapsed,3);
  assert.ok(crossing.units[0].z<-10);
  await snap('crossing');
  for (let i=0;i<5;i++) await frames(40);
  const warning=await frames(20);
  assert.equal(warning.elapsed,25);
  assert.ok(warning.ferry.warning && warning.ferry.seconds===5);
  assert.match(await page.locator('#crossings').innerText(),/东南/);
  assert.deepEqual(warning.renderedDecks,[0,2]);
  await snap('warning');
  const pause=await press('Escape');
  await snap('help');
  assert.deepEqual((await frames(20)).ferry,pause.ferry);
  await press('Escape');
  const before=await frames(48);
  assert.ok(before.elapsed<30 && before.ferry.seconds===1);
  const held=await frames();
  assert.equal(held.elapsed,30);
  assert.equal(held.ferry.pair,1);
  assert.ok(held.units[0].hp && held.ferry.held.includes(0));
  assert.deepEqual(held.renderedDecks,[0,1,3]);
  assert.match(await page.locator('#crossings').innerText(),/只出不进/);
  assert.ok(Math.hypot(held.units[0].x-before.units[0].x,held.units[0].z-before.units[0].z)<.1);
  await snap('held');
  await frames();
  await key.down('w');
  const clear=await frames(14);
  await key.up('w');
  assert.ok(clear.units[0].hp && clear.units[0].z<-16);
  assert.deepEqual(clear.ferry.held,[]);
  assert.deepEqual(clear.renderedDecks,[1,3]);
  await snap('closed');
  if (process.env.STEAM_ISLES_FULL) {
    let state=clear, transfers=1, sawBeacon=false;
    for (let i=0;i<85 && state.screen==='play';i++) {
      const previous=state.ferry.pair;
      state=await frames(40);
      if (state.ferry.pair!==previous) transfers++;
      assert.deepEqual(state.renderedDecks,[0,1,2,3].filter(id=>
        id%2===state.ferry.pair || state.ferry.held.includes(id)));
      if (state.beacon.open && !sawBeacon) {
        sawBeacon=true;
        assert.ok(state.converging && state.renderedBeam!==null);
        await snap('finale');
      }
    }
    assert.ok(sawBeacon && state.winner && state.elapsed<=360 && transfers>=7);
    assert.equal(state.screen,'result');
    assert.match(await page.locator('#modal small').textContent(),/风车渡口/);
    await snap('result');
    console.log('Ferry full clock',state.elapsed,state.winner,state.reason,'switches',transfers);
  }
  const retry=process.env.STEAM_ISLES_FULL ? await press('Enter') : await press('Escape','ArrowDown','Enter');
  assert.equal(retry.ferry.seconds,30);
  assert.deepEqual(retry.renderedDecks,[0,2]);
  const small=await press('Escape','ArrowUp','Enter','ArrowDown');
  assert.equal(small.mapId,'bay');
  assert.equal(await page.locator('[data-pick=island]').isVisible(),false);
  assert.equal((await press('ArrowUp')).mapId,'ferry');
  const original=await press('c','Enter');
  assert.equal(original.renderedMap,'isles');
  assert.ok(!original.ferry && !original.renderedDecks);
  assert.equal(await page.locator('#crossings').isVisible(),false);
  target.searchParams.set('practice','beacon');
  await enter();
  await press('c','c','Enter');
  await frames(20);
  const crew=await press('e');
  assert.ok(crew.practice && crew.ferry.warning && crew.beacon.preview && crew.order==='chase');
  const opened=await frames(50);
  assert.ok(opened.beacon.open && opened.renderedBeam!==null && Math.cos(opened.beacon.angle-opened.renderedBeam)>.999);
  assert.equal(opened.ferry.pair,1);
  assert.deepEqual(opened.renderedDecks,[1,3]);
  await snap('beacon');
  assert.deepEqual(errors,[]);
  console.log('Ferry passed: keyboard and click selection, crew, real bridge crossing, warning, hold, exit, fold, pause, restart, map isolation and beacon.');
}).catch(e=>{console.error(e);process.exitCode=1;});
