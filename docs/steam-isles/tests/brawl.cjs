const assert = require('node:assert/strict');
const path = require('node:path');
const {run} = require('./browser.cjs');

run(async ({browser,url,evidence})=>{
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const key = page.keyboard, errors = [];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{ if (r.status()>=400) errors.push(r.url()); });
  // Only advance the animation clock. All controls and results come from
  // real page events and the same fixed-step loop as the release.
  await page.addInitScript(()=>{
    let serial=0,now=performance.now();
    const pending = new Map();
    window.requestAnimationFrame = cb=>{pending.set(++serial,cb);return serial;};
    window.cancelAnimationFrame = id=>pending.delete(id);
    window.advanceIsles = n=>{
      for(let i=0;i<n;i++){
        now+=100;
        for (const [id,cb] of [...pending]) if(pending.delete(id)) cb(now);
      }
      return window.bayState();
    };
  });
  const frames = (n=1)=>page.evaluate(n=>window.advanceIsles(n),n);
  const snap = name=>page.screenshot({path:path.join(evidence,'v06-'+name+'.png')});
  const press = async (...names)=>{
    for(const k of names) await key.press(k);
    return frames();
  };
  const click = async choice=>{
    const box=await page.locator('[data-pick='+choice+']').boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    return frames();
  };
  const target = new URL(url);
  target.searchParams.set('inspect','');
  target.searchParams.set('seed',process.env.STEAM_ISLES_FULL ? '901' : '123');
  await page.goto(target.href);
  await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:50});
  const home = await frames(2);
  assert.deepEqual([home.screen,home.mode,home.mapId,home.renderedMap],['team','brawl','isles','isles']);
  assert.equal(await page.locator('.badge:visible').count(),4);
  assert.equal(await page.locator('[data-pick=map]').isDisabled(),true);
  await snap('teams');
  const squads=['duck','bear','rabbit','squirrel'];
  for (const [i,side] of squads.entries()) {
    if (i===2) await click('rabbit');
    else if (i) await press('ArrowRight');
    const start = i===2 ? await click('start') : await press('Enter');
    assert.equal(start.screen,'play');
    assert.equal(start.team,side);
    assert.equal(start.active,i*3);
    assert.equal(start.units.length,12);
    assert.deepEqual(start.bases.map(b=>b.team),squads);
    assert.deepEqual(start.forts.map(f=>f.team),squads);
    assert.ok(start.minimap.side>0 && !start.winner && !start.spectating && !start.shots);
    assert.equal(await page.locator('#score div:visible').count(),4);
    assert.equal(await page.locator('time').innerText(),'05:00');
    await snap(side);
    await frames(20);
    if (i===3) break;
    const back = await press('Escape','ArrowUp','Enter');
    assert.equal(back.screen,'team');
  }
  const from = await frames();
  await key.down('w');
  await page.mouse.move(990,626);
  await page.mouse.down();
  await frames(9);
  await key.press('e');
  const moving = await frames(4);
  await page.mouse.up();
  await key.up('w');
  assert.ok(moving.shots>=2 && moving.camera.cz>from.camera.cz+2);
  const driver=moving.units[moving.active];
  assert.ok(driver.z>from.units[from.active].z+5);
  assert.ok(Math.cos(driver.aim-moving.renderedAim)>.999);
  assert.ok(Math.cos(driver.aim-Math.atan2((626-moving.aimOrigin.y)/.7,990-moving.aimOrigin.x))>.998);
  assert.ok(moving.focus && moving.focus!==moving.team);
  const echo=await press('q');
  assert.ok(echo.renderedEcho && echo.echo.team==='squirrel');
  await snap('echo');
  await key.down('Tab');
  await frames();
  assert.equal(await page.locator('#info tbody tr').count(),12);
  await snap('roster');
  await key.up('Tab');
  const pause=await press('Escape');
  assert.equal(pause.screen,'pause');
  assert.equal((await frames(3)).time,pause.time);
  await press('Escape');
  const fight=await frames(25);
  assert.ok(fight.units.some(u=>u.team!==fight.team && u.hits));
  assert.ok(fight.renderedEchoes>=1);
  await snap('isles');
  const restart=await press('Escape','ArrowDown','Enter');
  assert.ok(!restart.shots && !restart.echo && restart.order==='auto');
  assert.equal(restart.team,'squirrel');
  await press('Escape','ArrowUp','Enter');
  await click('castle');
  assert.equal(await page.locator('.badge:visible').count(),2);
  const legacy=await press('Enter');
  assert.equal(await page.locator('#score div:visible').count(),2);
  assert.equal(legacy.minimap,null);
  assert.equal(legacy.units.length,6);
  assert.equal(legacy.renderedMap,'bay');
  await press('Escape','ArrowUp','Enter','ArrowUp');
  const back=await press('Enter');
  assert.equal(back.team,'squirrel');
  assert.equal(back.units.length,12);
  console.log('Brawl passed: four playable teams, 12 drivers, 4 moving castles, map, live AI, orders, echoes, mouse aim, restart and legacy modes.',fight.draws,'draw calls');
  if (process.env.STEAM_ISLES_FULL) {
    let state=back, watched=false;
    for(let i=0;i<220 && state.screen==='play';i++){
      state=await frames(20);
      if (state.screen==='play' && state.spectating && !watched) {
        watched=true;
        await snap('watch');
        const after=await press('Space');
        assert.notEqual(after.follow,state.follow);
        assert.equal(after.active,state.active);
      }
    }
    assert.ok(state.winner);
    assert.ok(watched);
    assert.equal(state.screen,'result');
    assert.equal(await page.locator('#info tr').count(),5);
    await snap('result');
    console.log('Full clock',state.time,state.winner,'spectator',watched);
    const again=await press('Enter');
    assert.ok(!again.winner && !again.spectating && again.units.every(u=>u.hp));
  }
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
