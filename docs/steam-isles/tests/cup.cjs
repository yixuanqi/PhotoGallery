const assert=require('node:assert/strict');
const path=require('node:path');
const {run}=require('./browser.cjs');

run(async ({browser,url,evidence})=>{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const target=new URL(url), errors=[];
  target.searchParams.set('inspect','');
  target.searchParams.set('cup','1');
  target.searchParams.set('map','ferry');
  // With the enlarged maps, driving into the closing contest in round one
  // exercises the spectator handoff and both fast-forward transitions.
  target.searchParams.set('seed','4');
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url());});
  // Drive only the animation clock. All starts, returns, resumptions,
  // standings, postcards and flags come from the public game controls.
  await page.addInitScript(()=>{
    let id=0, time=performance.now();
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=n=>pending.delete(n);
    window.advanceCup=n=>{
      while(n-->0) {
        time+=100;
        for (const [i,cb] of [...pending]) if (pending.delete(i)) cb(time);
      }
      return window.bayState();
    };
  });
  const frames=(n=1)=>page.evaluate(n=>window.advanceCup(n),n);
  const press=async (...codes)=>{
    for (const code of codes) await page.keyboard.press(code);
    return frames();
  };
  const snap=name=>page.screenshot({path:path.join(evidence,'cup-'+name+'.png')});
  const panel=(state,which)=>{
    assert.equal(state.screen,'festival');
    assert.equal(state.festival.page,which);
  };
  async function lobby(reload=false) {
    if (reload) await page.reload();
    else await page.goto(target.href);
    await page.waitForFunction(()=>typeof window.bayState==='function',null,{polling:50});
    const state=await frames(2);
    panel(state,'lobby');
    return state.festival;
  }
  async function backToTeam() {
    const paused=await press('Escape');
    assert.equal(paused.screen,'pause');
    assert.equal((await frames(5)).time,paused.time);
    const home=await press('ArrowUp','Enter');
    assert.equal(home.screen,'team');
    return home;
  }
  async function checkSingle(active,flag=null) {
    const single=await press('Enter');
    assert.equal(single.screen,'play');
    assert.ok(!Number.isInteger(single.cupRound) || single.cupRound<0);
    assert.equal(single.renderedFlag,flag);
    if (flag) await snap('equipped');
    const home=await backToTeam();
    assert.deepEqual(home.festival.active,active);
  }
  async function discard(active) {
    const warning=await press('r');
    panel(warning,'discard');
    assert.deepEqual(warning.festival.active,active);
    await snap('discard');
    const cancel=await press('Escape');
    panel(cancel,'lobby');
    assert.deepEqual(cancel.festival.active,active);
    const gone=await press('r','Enter');
    assert.equal(gone.screen,'team');
    assert.equal(gone.festival.active,null);
  }

  const empty=await lobby();
  assert.equal(empty.active,null);
  assert.equal(empty.book.played,0);
  const pickRabbit=()=>press('ArrowRight','ArrowRight','x');
  await pickRabbit();
  assert.equal(await page.locator('#festival .squads [aria-pressed=true]').getAttribute('data-event'),'rabbit');
  assert.match(await page.locator('#festival [data-event=model]').innerText(),/飞燕号/);
  await snap('lobby');
  const start=await press('Enter');
  const first=start.festival.active;
  assert.deepEqual([start.screen,start.team,start.cupRound,start.mapId,start.model],['play','rabbit',0,'ferry','swift']);
  assert.deepEqual(first.rounds.map(r=>r.mapId),['ferry','isles','ferry']);
  assert.equal(first.seed,4);
  assert.ok(first.rounds.every(r=>r.result===null));
  await frames(30);
  assert.deepEqual((await lobby(true)).active,first);
  const locked=await press('ArrowLeft','c','z');
  assert.deepEqual(locked.festival.active,first);
  assert.equal(await page.locator('#festival .squads button:disabled').count(),4);
  const resumed=await press('Enter');
  assert.equal(resumed.cupRound,0);
  assert.ok(resumed.time<.2 && resumed.elapsed===0 && !resumed.practice);
  const home=await backToTeam();
  assert.deepEqual(home.festival.active,first);
  await checkSingle(first);
  panel(await press('t'),'lobby');
  await discard(first);
  const reset=await lobby(true);
  assert.equal(reset.active,null);
  assert.deepEqual(reset.book,empty.book);
  assert.deepEqual(errors,[]);
  console.log('Cup entry passed: rabbit, swift, locked schedule, reload, single-game isolation and confirmed discard.');
  if (!process.env.STEAM_ISLES_FULL) return;

  await pickRabbit();
  const models=['swift','heavy','standard'];
  const results=[];
  let podium, skipped=0;
  for (let i=0;i<3;i++) {
    if (i) await press('x');
    let s=await press('Enter');
    assert.deepEqual([s.screen,s.cupRound,s.team,s.model,s.mapId,s.renderedMap],
      ['play',i,'rabbit',models[i],first.rounds[i].mapId,first.rounds[i].mapId]);
    assert.equal(s.festival.active.rounds[i].seed,first.rounds[i].seed);
    assert.deepEqual(s.festival.active.rounds.slice(0,i).map(r=>r.result),results);
    assert.ok(!s.practice && !s.winner && !s.spectating && !s.echo);
    s=await frames(22);
    await snap('round-'+(i+1));
    let fast=false, driving=false;
    for (let batch=0;batch<64 && s.screen==='play';batch++) {
      if (!driving && !s.spectating && s.elapsed>=284 && s.elapsed<290) {
        s=await frames(Math.round((290-s.elapsed)*10));
        await page.keyboard.down('w');
        driving=true;
      }
      if (s.spectating && !fast) {
        fast=true;
        skipped++;
        const elapsed=s.elapsed;
        s=await press('Enter');
        if (s.screen==='play') {
          assert.ok(s.fast && s.elapsed>elapsed+1);
          const slow=await press('Enter');
          assert.ok(!slow.fast && slow.elapsed-s.elapsed<.11);
          s=await press('Enter');
        }
      } else s=await frames(60);
    }
    if (driving) await page.keyboard.up('w');
    assert.equal(s.screen,'result');
    assert.ok(s.winner && s.elapsed<=360);
    const cup=i===2 ? s.festival.complete : s.festival.active;
    const result=cup.rounds[i].result;
    assert.equal(result.winner,s.winner);
    assert.equal(result.reason,s.reason);
    assert.equal(result.rows.length,4);
    assert.deepEqual(cup.rounds.map(r=>r.result),[...results,result,...Array(2-i).fill(null)]);
    results.push(result);
    assert.deepEqual((await frames(8)).festival,s.festival,'A result must be credited once');
    await snap('result-'+(i+1));
    console.log('Cup round',i+1,s.mapId,s.model,s.elapsed,s.winner,s.reason,'fast finish',fast);
    const menu=await press('Enter');
    panel(menu,i===2?'podium':'lobby');
    assert.equal(await page.locator('#festival .cup-table tbody tr').count(),4);
    if (i===2) {
      podium=menu.festival;
    } else {
      assert.equal(menu.festival.book.played,0);
      assert.equal(await page.locator('#festival .stages .finished').count(),i+1);
      await snap('standings-'+(i+1));
      assert.deepEqual((await lobby(true)).active,cup);
      if (i===0) {
        assert.equal((await press('Escape')).screen,'team');
        await checkSingle(cup);
        panel(await press('t'),'lobby');
      }
    }
  }

  assert.ok(skipped>0,'Exercise fast-forward in spectator mode');
  assert.equal(podium.active,null);
  assert.deepEqual(podium.complete.rounds.map(r=>r.result),results);
  const points=team=>results.map(r=>r.rows.find(row=>row.team===team).points);
  const total=team=>points(team).reduce((a,b)=>a+b,0);
  const rank=1+results[0].rows.filter(r=>total(r.team)>total('rabbit')).length;
  const award=rank===1?'champion':rank<=3?'podium':'finish';
  assert.equal(podium.book.played,1);
  assert.equal(podium.book.best,rank);
  assert.deepEqual(podium.book.cards,[{team:'rabbit',rank,points:points('rabbit'),mapId:'ferry'}]);
  assert.equal(await page.locator('#festival .mine td:last-child').textContent(),String(total('rabbit')));
  await snap('podium');
  const received=await press('Enter');
  assert.equal(received.screen,'team');
  assert.equal(received.festival.book.flag,award);
  const saved=await lobby(true);
  assert.equal(saved.active,null);
  assert.deepEqual(saved.book,received.festival.book);
  panel(await press('Escape','p'),'album');
  assert.equal(await page.locator('#festival .cards li').count(),1);
  assert.ok((await page.locator('#festival .strap').innerText()).includes('最佳第 '+rank+' 名'));
  const picked=()=>page.locator('#festival .medals [aria-pressed=true]').getAttribute('data-event');
  const before=await picked();
  await snap('album');
  await press('ArrowRight');
  assert.notEqual(await picked(),before);
  await press('ArrowLeft');
  assert.equal(await picked(),before);
  const unequipped=await press('Enter');
  assert.equal(unequipped.screen,'team');
  assert.equal(unequipped.festival.book.flag,'none');
  await checkSingle(null);
  const equipped=await press('p','Enter');
  assert.equal(equipped.festival.book.flag,'finish');
  const loaded=await lobby(true);
  assert.equal(loaded.book.flag,'finish');
  assert.equal(loaded.book.played,1);
  await press('Escape');
  await checkSingle(null,'finish');
  const fresh=await press('t','Enter');
  await backToTeam();
  await press('t');
  await discard(fresh.festival.active);
  const retained=await lobby(true);
  assert.equal(retained.active,null);
  assert.deepEqual(retained.book,loaded.book);
  assert.deepEqual(errors,[]);
  console.log('Three-round cup passed: totals, reload, podium, album, flag rendering and award persistence.',{rank,award,skipped});
}).catch(e=>{console.error(e);process.exitCode=1;});
