const assert=require('node:assert/strict');
const path=require('node:path');
const {run}=require('./browser.cjs');

run(async ({browser,url,evidence})=>{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[], key=page.keyboard, target=new URL(url);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url());});
  target.searchParams.set('inspect','');
  target.searchParams.set('seed','18');
  target.searchParams.set('map','ferry');
  target.searchParams.delete('weather');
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
  const skySetting=()=>page.evaluate(()=>localStorage.getItem('steam-isles.sky.v1'));
  const initialSetting=await skySetting();
  assert.equal(home.dynamicWeather,true);
  assert.ok(Number.isInteger(home.sunColor));
  assert.deepEqual(home.renderedWeather,[]);
  function checkSky(state,phase,name,...layers) {
    assert.equal(state.dynamicWeather,true);
    assert.equal(state.weather.phase,phase);
    assert.equal(state.weather.name,name);
    for (const layer of layers) {
      assert.ok(state.renderedWeather.includes(layer),name+' at '+state.elapsed+'s missing '+layer);
    }
    assert.equal(state.sunColor===home.sunColor,phase==='sun');
  }
  function checkClear(state) {
    assert.equal(state.dynamicWeather,false);
    assert.equal(state.weather,null);
    assert.deepEqual(state.renderedWeather,[]);
    assert.equal(state.sunColor,home.sunColor);
  }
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
    // Hit-test the visible buttons. The transparent heading spans the page.
    checkClear(await click('sky'));
    assert.equal((await press('b')).dynamicWeather,true);
    for (const [button,expected] of [['cup','lobby'],['album','album']]) {
      assert.equal((await click(button)).festival.page,expected);
      assert.equal((await press('Escape')).screen,'team');
    }
  }
  await press('Enter');
  const start=await frames(19);
  assert.ok(start.time===2 && start.units.length===12 && start.ferry && start.minimap);
  checkSky(start,'sun','晴昼');
  assert.deepEqual(start.renderedWeather,[]);
  assert.deepEqual(start.renderedDecks,[0,2]);
  assert.equal(start.cover.filter(r=>r.kind==='mill').length,4);
  await snap('spawn');
  // From the expanded quay approach the NE span diagonally, then stop.
  await key.down('d');
  await frames(4);
  await key.up('d');
  await key.down('w');
  await frames(17);
  await key.down('a');
  await frames(2);
  await key.up('a');
  const crossing=await frames(7);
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
  checkSky(clear,'rain','阵雨','rain-strokes','rain-ripples','bridge-lanterns','open-ferry-buoys');
  await snap('closed');
  if (process.env.STEAM_ISLES_FULL) {
    let state=clear, transfers=1, sawBeacon=false;
    // Sample the same play-through. The night shower starts at landfall,
    // before a team can end the match by winning the beacon.
    const skies=[
      [35,'rain','rain','阵雨','rain-strokes','rain-ripples'],
      [150,'sunset','sunset','夕照','water-glints'],
      [195,'night-rain','rain','夜雨','rain-strokes','fireflies','bridge-lanterns'],
      [206,'night','night','萤火夜','fireflies','water-glints','lantern-pools'],
    ];
    for (let i=0;i<85 && state.screen==='play';i++) {
      const previous=state.ferry.pair;
      state=await frames(40);
      if (skies.length && state.elapsed>=skies[0][0]) {
        const [,file,...expected]=skies.shift();
        checkSky(state,...expected);
        await snap(file);
      }
      if (state.ferry.pair!==previous) transfers++;
      assert.deepEqual(state.renderedDecks,[0,1,2,3].filter(id=>
        id%2===state.ferry.pair || state.ferry.held.includes(id)));
      if (state.beacon.open && !sawBeacon) {
        sawBeacon=true;
        assert.ok(state.converging && state.renderedBeam!==null);
        await snap('finale');
      }
    }
    assert.deepEqual(skies,[]);
    assert.ok(sawBeacon && state.winner && state.elapsed<=360 && transfers>=7);
    assert.equal(state.screen,'result');
    assert.match(await page.locator('#modal small').textContent(),/风车渡口/);
    await snap('result');
    console.log('Ferry full clock',state.elapsed,state.winner,state.reason,'switches',transfers);
  }
  const retry=process.env.STEAM_ISLES_FULL ? await press('Enter') : await press('Escape','ArrowDown','Enter');
  checkSky(retry,'sun','晴昼');
  assert.deepEqual(retry.renderedWeather,[]);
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
  checkSky(crew,'night','萤火夜','bridge-lanterns','fireflies');
  assert.ok(!crew.renderedWeather.includes('open-ferry-buoys'));
  const opened=await frames(50);
  assert.ok(opened.beacon.open && opened.renderedBeam!==null && Math.cos(opened.beacon.angle-opened.renderedBeam)>.999);
  assert.equal(opened.ferry.pair,1);
  assert.deepEqual(opened.renderedDecks,[1,3]);
  checkSky(opened,'night','萤火夜','open-ferry-buoys');
  await snap('beacon');
  const frozen=await press('Escape');
  checkClear(await press('b'));
  assert.equal(await skySetting(),'clear');
  const restored=await press('b');
  assert.equal(restored.dynamicWeather,true);
  assert.equal(await skySetting(),'auto');
  assert.equal(restored.screen,'pause');
  for (const key of ['elapsed','weather','renderedWeather','sunColor','beacon','ferry']) {
    assert.deepEqual(restored[key],frozen[key],key+' changed during pause');
  }
  if (process.env.STEAM_ISLES_FULL) {
    // A saved preference survives a reload, whereas a practice link can
    // override that preference without changing the next ordinary match.
    checkClear(await press('b'));
    assert.equal((await enter()).dynamicWeather,false);
    await press('Enter','Escape');
    assert.equal((await press('b')).dynamicWeather,true);
    assert.equal(await skySetting(),'auto');
    target.searchParams.set('weather','clear');
    await enter();
    await press('Enter');
    const fixed=await frames(20);
    assert.ok(fixed.practice && fixed.beacon.preview);
    checkClear(fixed);
    assert.equal(await skySetting(),'auto');
    await snap('clear');
  }
  await page.evaluate(value=>{
    if (value===null) localStorage.removeItem('steam-isles.sky.v1');
    else localStorage.setItem('steam-isles.sky.v1',value);
  },initialSetting);
  assert.equal(await skySetting(),initialSetting);
  assert.deepEqual(errors,[]);
  console.log('Ferry passed: keyboard and click selection, crew, bridge crossing, warning, hold, exit, fold, rain, night lights, weather toggle, restart, map isolation and beacon.');
}).catch(e=>{console.error(e);process.exitCode=1;});
