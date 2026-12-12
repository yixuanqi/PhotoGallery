const assert=require('node:assert/strict');
const path=require('node:path');
const {run}=require('./browser.cjs');

// Only the display clock is stepped. Select the map and take a pack by driving.
run(async({browser,url,evidence})=>{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],target=new URL(url);
  target.searchParams.set('inspect','');
  target.searchParams.set('seed','3');
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  await page.addInitScript(()=>{
    let time=performance.now(),id=0;
    const queued=new Map();
    window.requestAnimationFrame=fn=>{ queued.set(++id,fn);return id; };
    window.cancelAnimationFrame=i=>queued.delete(i);
    window.advanceDrops=n=>{
      while(n-->0) {
        time+=100;
        for(const [i,fn] of [...queued]) if(queued.delete(i)) fn(time);
      }
      return window.bayState();
    };
  });
  const frames=(n=1)=>page.evaluate(n=>window.advanceDrops(n),n);
  const press=async(...keys)=>{for(const key of keys) await page.keyboard.press(key);return frames();};
  const snap=name=>page.screenshot({path:path.join(evidence,'tactics-'+name+'.png')});
  const rendered=s=>assert.deepEqual(s.renderedPacks,s.packs.map(p=>p.id));
  for(const map of ['isles','ferry']) {
    target.searchParams.set('map',map);
    await page.goto(target.href);
    await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:40});
    assert.deepEqual((await frames(2)).renderedPacks,[]);
    await press('Enter');
    const start=await frames(19);
    assert.deepEqual(start.bounds,{x:36,z:36});
    assert.equal(start.mapId,map);
    assert.ok(start.cover.length>=25);
    assert.equal(start.packs.length,4);
    assert.equal(new Set(start.packs.map(p=>p.kind)).size,4);
    rendered(start);
    await snap(map+'-opening');
    await page.keyboard.down('w');
    const drive=await frames(7);
    await page.keyboard.up('w');
    assert.equal(drive.units[0].buff.kind,'speed');
    assert.ok(!drive.packs.some(p=>p.id===0));
    rendered(drive);
    assert.match(await page.locator('#perk').innerText(),/35%/);
    assert.ok(new Set(drive.units.slice(3).map(u=>u.role)).size>=2);
    await snap(map+'-buff');
    const paused=await press('Escape'),still=await frames(31);
    assert.deepEqual(paused.units[0].buff,still.units[0].buff);
    assert.equal(paused.packTime,still.packTime);
    assert.match(await page.locator('#info').innerText(),/技能包/);
    await press('Escape');
    await page.keyboard.down('Tab');
    await frames();
    assert.match(await page.locator('#info thead').innerText(),/分工/);
    assert.match(await page.locator('#info tbody').innerText(),/疾风/);
    await snap(map+'-roles');
    await page.keyboard.up('Tab');
    const refresh=await frames(191);
    assert.equal(refresh.units[0].buff,null);
    assert.equal(await page.locator('#perk').textContent(),'');
    assert.ok(refresh.packs.length && refresh.packs.every(p=>p.id>=4));
    rendered(refresh);
    await snap(map+'-refresh');
    const restart=await press('Escape','ArrowDown','Enter');
    assert.deepEqual(restart.packs,start.packs);
    assert.ok(restart.units.every(u=>!u.buff));
    assert.ok(restart.forts.every(f=>!f.ward));
    const old=await press('Escape','ArrowUp','Enter','ArrowDown','Enter');
    assert.equal(old.mode,'castle');
    assert.deepEqual(old.renderedPacks,[]);
    assert.equal(old.packs,undefined);
    assert.equal(await page.locator('#conditions').isVisible(),false);
  }
  assert.deepEqual(errors,[]);
  console.log('Both islands passed pack rendering, driving pickup, crew roles, pause, refresh, restart and legacy isolation.');
}).catch(e=>{console.error(e);process.exitCode=1;});
