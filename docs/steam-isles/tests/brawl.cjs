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
  const snap = name=>page.screenshot({path:path.join(evidence,'v09-'+name+'.png')});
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
  // This series exercises the spectator handoff and a full 12-second claim.
  target.searchParams.set('seed',process.env.STEAM_ISLES_FULL ? '10' : '123');
  await page.goto(target.href);
  await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:50});
  const home = await frames(2);
  assert.deepEqual([home.screen,home.mode,home.mapId,home.renderedMap],['team','brawl','isles','isles']);
  assert.equal(await page.locator('.badge:visible').count(),4);
  assert.equal(await page.locator('#build').textContent(),'v'+require('../package.json').version);
  assert.equal(await page.locator('[data-pick=map]').isDisabled(),false);
  assert.equal(home.rule,'chase');
  assert.equal((await press('z')).rule,'classic');
  assert.equal(await page.locator('#map-name').innerText(),'经典占塔');
  assert.equal((await click('map')).rule,'chase');
  await snap('teams');
  const squads=['duck','bear','rabbit','squirrel'];
  const abilities=['踏浪漂行','蜂蜜护盾','弹跳冲刺','松果回声'];
  assert.deepEqual(await page.locator('.badge small:visible').allTextContents(),abilities);
  for(const [width,height] of [[390,844],[844,390],[1366,768]]){
    await page.setViewportSize({width,height});
    await frames(2);
    const gap=await page.evaluate(()=>document.querySelector('.launch').getBoundingClientRect().top-
      Math.max(...Array.from(document.querySelectorAll('.badge small'),el=>el.getBoundingClientRect().bottom)));
    await snap('title-'+width);
    assert.ok(gap>=0,'Ability labels overlapped the launcher at '+width+' by '+(-gap)+'px');
  }
  await page.setViewportSize({width:1440,height:900});
  await frames(2);
  for (const [i,side] of squads.entries()) {
    if (i===2) await click('rabbit');
    else if (i) await press('ArrowRight');
    assert.ok((await page.locator('.lesson').innerText()).includes(abilities[i]));
    const start = i===2 ? await click('start') : await press('Enter');
    assert.equal(start.screen,'play');
    assert.equal(start.team,side);
    assert.equal(start.active,i*3);
    assert.equal(start.units.length,12);
    assert.equal(start.tide.phase,'low');
    assert.ok(!start.beacon.open && !start.converging);
    assert.deepEqual(start.bases.map(b=>b.team),squads);
    assert.deepEqual(start.forts.map(f=>f.team),squads);
    assert.ok(start.minimap.side>0 && !start.winner && !start.spectating && !start.shots);
    assert.equal(await page.locator('#score div:visible').count(),4);
    assert.equal(await page.locator('time').innerText(),'05:00');
    await snap(side);
    await frames(20);
    if (i===3) break;
    if (i===0) await key.down('a');
    await press('Space');
    const skill=await frames();
    if (i===0) await key.up('a');
    assert.ok(skill.units[skill.active][['drift','guard','lift'][i]]>0);
    assert.equal(skill.dashes,1);
    assert.equal(await page.locator('#dash.acting').count(),1);
    await snap(side+'-action');
    await press('Space');
    const expired=await frames(14);
    assert.equal(expired.dashes,1);
    assert.ok((await page.locator('#dash b').innerText()).includes(abilities[i]));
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
  assert.ok(echo.echo.enhanced && echo.echoCooldown>9 && echo.echoCooldown<=10);
  assert.match(await page.locator('#echo b').innerText(),/强化回放/);
  await snap('echo');
  await key.down('Tab');
  await frames();
  assert.equal(await page.locator('#info tbody tr').count(),12);
  await snap('roster');
  await key.up('Tab');
  const pause=await press('Escape');
  assert.equal(pause.screen,'pause');
  assert.match(await page.locator('#info').innerText(),/松果回声/);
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
  assert.equal(await page.locator('.badge small:visible').count(),0);
  const legacy=await press('Enter');
  assert.equal(await page.locator('#score div:visible').count(),2);
  assert.equal(legacy.minimap,null);
  assert.equal(legacy.units.length,6);
  assert.equal(legacy.renderedMap,'bay');
  assert.equal(legacy.weather,null);
  assert.deepEqual(legacy.renderedWeather,[]);
  assert.equal(legacy.sunColor,home.sunColor);
  assert.equal(await page.locator('#waters').isVisible(),false);
  assert.equal(await page.locator('#objective').isVisible(),false);
  await press('Escape','ArrowUp','Enter','ArrowUp');
  const back=await press('Enter');
  assert.equal(back.team,'squirrel');
  assert.equal(back.units.length,12);
  console.log('Brawl passed: four playable teams, 12 drivers, 4 moving castles, map, live AI, orders, echoes, mouse aim, restart and legacy modes.',fight.draws,'draw calls');
  if (process.env.STEAM_ISLES_FULL) {
    let state=back, watched=false;
    const at=async elapsed=>{
      const scheduled=Math.round((elapsed+2-state.time)*10);
      for(let i=0;i<scheduled;i+=40) state=await frames(Math.min(40,scheduled-i));
      assert.ok(Math.abs(state.elapsed-elapsed)<.01);
    };
    await at(27);
    assert.equal(state.tide.phase,'rising');
    await snap('rising');
    await at(40);
    assert.equal(state.tide.deep,1.85);
    await snap('high');
    const waterPause=await press('Escape');
    assert.deepEqual((await frames(8)).tide,waterPause.tide);
    state=await press('Escape');
    await at(66);
    assert.equal(state.tide.deep,0);
    await at(122);
    assert.ok(state.converging);
    await at(160);
    assert.ok(state.forts.every(f=>f.hp && Math.hypot(f.x,f.z)<13));
    await snap('crossing');
    await at(196);
    assert.ok(state.forts.filter(f=>f.hp).every(f=>Math.hypot(f.x,f.z)<7));
    await key.down('w');
    await at(200);
    await key.up('w');
    await snap('gather');
    await at(210);
    assert.ok(state.beacon.open);
    assert.equal(await page.locator('#claims span').count(),4);
    await at(216);
    await snap('beacon');
    const siege=await press('Escape');
    assert.deepEqual((await frames(4)).beacon,siege.beacon);
    state=await press('Escape');
    let contest=state.beacon.contested, captured=false;
    for(let i=0;i<220 && state.screen==='play';i++){
      state=await frames(20);
      contest ||= state.beacon.contested;
      if (!captured && state.beacon.scorer && state.beacon.scores[state.beacon.scorer]>2 && !state.winner) {
        await snap('claim');
        captured=true;
      }
      if (state.screen==='play' && state.spectating && !watched) {
        watched=true;
        await snap('watch');
        const after=await press('Space');
        assert.notEqual(after.follow,state.follow);
        assert.equal(after.active,state.active);
      }
    }
    assert.ok(state.winner);
    assert.ok(watched && captured && contest);
    assert.equal(state.reason,'beacon');
    assert.equal(state.beacon.scores[state.winner],12);
    assert.equal(state.screen,'result');
    assert.equal(await page.locator('#victor img').getAttribute('src'),'./bay/'+state.winner+'.svg');
    assert.equal(await page.locator('#info tr').count(),5);
    assert.match(await page.locator('#info').innerText(),/其中追光/);
    await page.locator('#victor').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
    await snap('result');
    console.log('Full clock',state.time,state.winner,'spectator',watched);
    const again=await press('Enter');
    assert.ok(!again.winner && !again.spectating && again.units.every(u=>u.hp));
    assert.ok(!again.beacon.open && !again.converging && !again.tide.deep);
    assert.equal(await page.locator('#victor img').count(),0);
    assert.equal(await page.locator('#claims span').count(),0);
  }
  // Launch the public practice link through the same team screen as a normal game.
  target.searchParams.set('practice','beacon');
  target.searchParams.set('seed','4');
  await page.goto(target.href);
  await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:50});
  await frames(2);
  await press('Enter');
  const preview=await frames(20);
  assert.ok(preview.practice && preview.beacon.preview && !preview.beacon.open);
  assert.equal(preview.weather.phase,'night');
  assert.ok(preview.renderedWeather.includes('bridge-lanterns'));
  assert.ok(!preview.renderedWeather.includes('open-ferry-buoys'));
  assert.notEqual(preview.sunColor,home.sunColor);
  assert.equal(preview.beacon.start,0);
  assert.ok(preview.renderedBeam!==null && Math.cos(preview.renderedBeam)>.999);
  assert.match(await page.locator('#objective b').innerText(),/东侧/);
  assert.equal(await page.locator('#objective .sweep').count(),1);
  const rally=await press('e');
  assert.equal(rally.order,'chase');
  assert.deepEqual(rally.units.slice(1,3).map(u=>u.duty).sort(),['runner','support']);
  await snap('preview');
  await key.down('Tab');
  await frames();
  for (const role of ['追光','接应']) assert.ok((await page.locator('#info tbody').innerText()).includes(role));
  await key.up('Tab');
  await key.down('w');
  await frames(14);
  await key.up('w');
  const opened=await frames(33);
  assert.ok(opened.beacon.open && !opened.beacon.preview);
  const paused=await press('Escape');
  const still=await frames(5);
  assert.deepEqual(still.beacon,paused.beacon);
  assert.equal(still.renderedBeam,paused.renderedBeam);
  await snap('instructions');
  await press('Escape');
  let scored=false;
  for (let n=0;n<80;n++){
    const s=await frames(2);
    assert.ok(s.renderedBeam!==null && Math.cos(s.renderedBeam-s.beacon.angle)>.999);
    if (s.beacon.rate!==.25 || s.beacon.lightScores[s.beacon.scorer]<.1) continue;
    const {scorer,lightScores}=s.beacon;
    assert.ok(s.beacon.contested && lightScores[scorer]>0);
    assert.match(await page.locator('#objective b').innerText(),/追光 ×¼/);
    assert.equal(await page.locator('#claims span.earning').count(),1);
    await snap('light');
    scored=true;
    break;
  }
  assert.ok(scored,'No contested light score in practice');
  await press('Escape','ArrowUp','Enter','z');
  const oldRule=await press('Enter');
  assert.equal(oldRule.rule,'classic');
  assert.ok(oldRule.practice && !oldRule.beacon.preview && !oldRule.beacon.chase);
  await frames(20);
  assert.equal((await press('e')).order,'attack');
  const classic=await frames(53);
  assert.ok(classic.beacon.open && classic.renderedBeam===null && !classic.units.some(u=>u.duty));
  assert.equal(await page.locator('#objective .sweep').count(),0);
  await snap('classic');
  console.log('Practice passed: preview, crew orders, live beam alignment, contested scoring and classic rules.');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
