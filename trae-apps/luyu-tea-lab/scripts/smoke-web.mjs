/* global document */
// Real Web artifact, real browser input, real Kit HTTP handlers. Test accounts
// and the primary RPC store exist only in the fixture. No service is started.
import { chromium } from 'playwright-core';
import { defineApp } from '@byted-trae/trae-app-kit';
import { getAppRuntime } from '@byted-trae/trae-app-runtime';
import inject from 'light-my-request';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { memoryRpc, testAppOptions } from '../tests/server-support.mjs';
import { exerciseScene } from './exercise-scene.mjs';

const dist = new URL('../dist/', import.meta.url);
const db = memoryRpc();
const app = await defineApp(testAppOptions(db))(fileURLToPath(dist));
const runtime = getAppRuntime(app);
await runtime.ready();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  channel: process.env.CHROME_BIN ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'],
});
const errors = [];
const page = await browser.newPage({viewport:{width:640,height:400},locale:'zh-CN'});
page.on('pageerror', error => errors.push(error.message));
let writes = 0;
let subject = 'browser-a';
const captures = process.env.CAPTURE_DIR;
const capture = async name => {
  if (!captures) return;
  await mkdir(captures,{recursive:true});
  await page.screenshot({path: join(captures, name+'.png'), timeout:60000});
};
try {
  const content = await readFile(new URL('index.html',dist));
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    assert.equal(url.origin,'https://tea-demo.invalid');
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:content});
    if (url.pathname === '/api/me') return route.fulfill({json:{uid:subject}});
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    if (req.method() === 'POST') writes++;
    const res = await inject(app, {method:req.method(),url:url.pathname,
      headers:{'x-test-subject':subject,'content-type':'application/json'},
      payload:req.postData() ?? undefined,timeout:5000});
    if (res.statusCode !== 200) errors.push(url.pathname + ' ' + res.statusCode);
    await route.fulfill({status:res.statusCode,body:res.payload,contentType:'application/json'});
  });
  await page.goto('https://tea-demo.invalid/', {timeout:60000});
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='品茗记录');
  // The public hosting shell inserts a persistent header after page load.
  // Reproduce only that layout. Do not modify tea state or test hit areas.
  const baseline = await page.locator('#btn-help').boundingBox();
  await page.evaluate(() => {
    const bar = document.createElement('trae-app-banner');
    bar.style.cssText = 'position:fixed;inset:0 0 auto;height:52px;display:block;z-index:10000;';
    document.body.prepend(bar);
  });
  for (const [width,height,barHeight] of [[1280,720,52],[390,780,64],[320,480,44]]) {
    await page.setViewportSize({width,height});
    await page.locator('trae-app-banner').evaluate((b,px)=>{b.style.height = px + 'px';},barHeight);
    await page.waitForFunction((h)=>document.getElementById('btn-help').getBoundingClientRect().top >= h,
      barHeight,{timeout:5000});
    for (const id of ['btn-help','btn-note','btn-reset','mode-ink']) {
      assert.ok(await page.locator('#'+id).evaluate(el=>{
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),id+' occluded at '+width);
    }
    await page.click('#btn-help',{timeout:3000});
    await page.waitForSelector('#help-card.open',{timeout:3000});
    await page.waitForFunction(()=>globalThis.getComputedStyle(document.getElementById('help-card')).opacity === '1');
    const card = await page.locator('#help-card').boundingBox();
    assert.ok(card.y >= barHeight && card.y + card.height <= height);
    await page.click('#btn-help');
    await page.click('#btn-note');
    await page.waitForSelector('#note-overlay.open');
    assert.ok((await page.locator('.note-close').boundingBox()).y >= barHeight);
    await page.keyboard.press('Escape');
  }
  await page.locator('trae-app-banner').evaluate(b=>b.remove());
  await page.setViewportSize({width:640,height:400});
  await page.waitForFunction(y=>Math.abs(document.getElementById('btn-help').getBoundingClientRect().top-y)<1,baseline.y,{timeout:5000});
  assert.equal(writes,0);
  console.log('PASS public header · add, resize, phone, control hit targets, help, tasting, remove, no writes');
  await capture('web-start');
  const result = await exerciseScene(page,{capture});
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='已同步');
  assert.equal(writes,1);
  assert.match(await page.textContent('#note-sync'), /已同步/);
  const t = db.records.get(subject).latestTasting;
  assert.deepEqual(result.note.scores,t.flavors.map(({label,val})=>[label,val]));
  const row = [t.grams.toFixed(1)+'g', t.totalMl+'ml', t.initTemp.toFixed(1)+'℃', t.steepSec+' 秒'];
  for (const value of row) assert(result.note.meta.includes(value), value);
  assert.equal(parseInt(result.note.meta.match(/水量 (\d+)ml/)[1]),t.totalMl);
  await page.setViewportSize({width:1000,height:730});
  await page.click('#btn-note');
  await page.waitForSelector('#note-overlay.open');
  await page.waitForFunction(()=>globalThis.getComputedStyle(document.getElementById('note-overlay')).opacity === '1');
  await capture('note');
  await page.keyboard.press('Escape');
  await page.reload({timeout:60000});
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='最近一泡');
  await page.click('#journal-toggle');
  assert.equal(await page.locator('#journal-scores span').count(),6);
  assert.match(await page.textContent('#journal-title'),/明前龙井/);
  await capture('recent');
  subject = 'browser-b';
  await page.click('#journal-action');
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='品茗记录');
  assert.equal(await page.locator('#journal-scores span').count(),0);
  assert.equal(db.records.get(subject).latestTasting,null);
  assert.equal(writes,1);
  assert.deepEqual(errors,[]);
  console.log('PASS Web · one browser gesture → one write → 3 note views → 6 matching flavors → reload → account switch');
  await page.setViewportSize({width:640,height:400});
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='品茗记录');
  await page.click('#btn-help');
  assert.equal(await page.locator('#single-hand').isChecked(), false);
  await page.click('#hand-mode');
  assert.equal(await page.locator('#single-hand').isChecked(), true);
  const drop = async (source, target) => {
    await page.mouse.move(...source);
    await page.mouse.down();
    await page.mouse.move(...target, {steps:6});
    await page.mouse.up();
    await page.mouse.move(340,345);
    await page.waitForSelector('#canvas-wrap.grabbing', {timeout:2000});
  };
  const settle = async () => {
    await page.waitForSelector('#canvas-wrap.grabbing', {state:'detached',timeout:30000});
    await page.evaluate(async () => {
      for (let i=0;i<12;i++) await new Promise(globalThis.requestAnimationFrame);
    });
  };
  // Cancel while positioning, before any water can leave the kettle.
  await drop([159,153], [272,121]);
  await page.mouse.click(340,345);
  await settle();
  assert.equal(writes,1);
  await drop([484,242], [272,121]);
  await settle();
  await drop([159,153], [272,121]);
  await settle();
  assert.equal(writes,1);
  await drop([274,174], [364,187]);
  await settle();
  await page.waitForFunction(()=>document.getElementById('journal-status').textContent==='已同步');
  assert.equal(writes,2);
  const saved = db.records.get(subject).latestTasting;
  assert.ok(saved.grams > 0 && saved.totalMl > 0 && saved.flavors.length === 6);
  await page.click('#journal-toggle');
  assert.deepEqual(await page.locator('#journal-scores span').allTextContents(),
    saved.flavors.map(f=>f.label+' '+f.val));
  assert.deepEqual(errors,[]);
  console.log('PASS single-hand drag · interrupt → scoop → kettle → tasting · one new write · six matching scores',saved.grams,saved.totalMl);

} finally {
  await browser.close();
  await runtime.close();
}
