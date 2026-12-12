const assert=require('node:assert/strict');
const path=require('node:path');
const {run}=require('./browser.cjs');

// Check live input and the modal/resize loop without replacing the browser clock.
run(async ({browser,url,evidence})=>{
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  const faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  page.on('requestfailed',r=>faults.push(r.url()));
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)faults.push(r.url());});
  await page.goto(url+'trial.html?inspect');
  await page.waitForSelector('#start');
  const snap=()=>page.evaluate(()=>window.trialState());
  await page.click('#guide');
  assert.equal((await snap()).screen,'guide');
  await page.keyboard.press('Escape');
  await page.click('#sound');await page.click('#sound');
  await page.click('#start');
  await page.waitForFunction(()=>window.trialState().ticks>14);
  await page.mouse.move(50,540);
  await page.mouse.down();
  await page.waitForFunction(()=>window.trialState().p.shot>0);
  const aiming=await snap();
  assert.ok(Math.abs(aiming.p.aim)>2.8);assert.equal(aiming.p.yaw,0);
  await page.mouse.up();
  await page.mouse.click(250,400,{button:'right'});
  await page.waitForFunction(()=>window.trialState().ghost);
  const frameTimes=await page.evaluate(async()=>{
    const list=[];
    for(let i=0;i<65;i++)list.push(await new Promise(resolve=>requestAnimationFrame(resolve)));
    return list.slice(1).map((t,i)=>t-list[i]).sort((a,b)=>a-b);
  });
  console.log('1920x1080, idle scene, 64 live RAF deltas (ms), p50/p95',
    frameTimes[31].toFixed(1),frameTimes[60].toFixed(1),aiming.gpu);
  await page.click('#pause');
  await page.setViewportSize({width:844,height:390});
  await page.waitForFunction(()=>document.querySelector('#scene').width===innerWidth);
  await page.screenshot({path:path.join(evidence,'guide-compact.png')});
  await page.click('#retry');
  assert.equal((await snap()).ghost,false);
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.trialState().p.x>-9.55);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('w');
  assert.equal((await snap()).screen,'pause');
  await page.click('#home');
  assert.equal((await snap()).screen,'cover');
  await page.setViewportSize({width:390,height:844});
  await page.click('#start');
  await page.waitForFunction(()=>window.trialState().ticks>20);
  assert.equal((await snap()).p.x,-10);
  assert.deepEqual(faults,[]);
  console.log('Live aim, right click, manual, sound toggle, restart, blur and resize passed.');
}).catch(e=>{console.error(e);process.exitCode=1;});
