// Run after npm run build with CHROME_BIN pointing to a Chromium executable.
// An offline parent frame emulates only the host handshake and transport.
// Tools run via Kit in-process. No TRAE login, model, network or listener.
import { exerciseScene } from './exercise-scene.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import inject from 'light-my-request';
import { defineApp } from '@byted-trae/trae-app-kit';
import { getAppRuntime } from '@byted-trae/trae-app-runtime';
import { testAppOptions, memoryRpc } from '../tests/server-support.mjs';
import { BrewEngine } from '../shared/brew-v46.js';

const dist = new URL('../dist/', import.meta.url);
const html = await readFile(new URL('mcp-app.html', dist), 'utf8');
const subject = 'offline-host-fixture';
const options = testAppOptions(memoryRpc(), subject);
const app = await defineApp({
  ...options,
  tools: {
    ...options.tools,
    current_user: { ...options.tools.current_user, run: () => ({ uid: subject }) },
  },
})(fileURLToPath(dist));
const runtime = getAppRuntime(app);
let requestId = 0;
async function call(name, args = {}) {
  const id = ++requestId;
  const res = await inject(app, {
    method: 'POST', url: '/__trae_mcp',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json', 'mcp-protocol-version': '2025-11-25',
    },
    payload: { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } },
  });
  assert.equal(res.statusCode, 200);
  const packet = res.headers['content-type'].includes('text/event-stream')
    ? res.payload.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => JSON.parse(l.slice(5))).find(x => x.id === id)
    : res.json();
  assert.ok(packet?.result && !packet.result.isError, 'Tool failed: ' + name);
  return packet.result;
}

const host = `<!DOCTYPE html><meta charset="utf-8">
<style>body{margin:0}iframe{width:100vw;height:100vh;display:block;border:none}</style>
<script>
  addEventListener('message', async event => {
    const frame = document.querySelector('iframe');
    if (event.source !== frame.contentWindow || event.origin !== 'https://view.invalid') return;
    const { id, method, params } = event.data;
    if (id == null) return;
    let result;
    if (method === 'ui/initialize') {
      result = { protocolVersion: params.protocolVersion, hostInfo: { name:'offline-host', version:'1.0' },
        hostCapabilities: { serverTools:{} }, hostContext:{ theme:'light', displayMode:'inline' } };
    } else if (method === 'tools/call') {
      result = await window.invokeFixture(params);
    } else throw Error('Unexpected request: ' + method);
    frame.contentWindow.postMessage({jsonrpc:'2.0',id,result}, event.origin);
  });
</script>
<iframe src="https://view.invalid/" sandbox="allow-scripts allow-same-origin"></iframe>`;

let browser;
const calls = [], errors = [];
try {
  await runtime.ready();
  const before = (await call('open_app')).structuredContent;
  assert.equal(before.latestTasting, null);
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    channel: process.env.CHROME_BIN ? undefined : 'chrome',
    args: ['--ignore-gpu-blocklist','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader',
      '--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, locale: 'zh-CN' });
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => errors.push(error.message));
  await page.exposeBinding('invokeFixture', async ({frame}, params) => {
    assert.equal(frame, page.mainFrame());
    assert.ok(['read_state','current_user','get_latest_tasting','save_tasting'].includes(params.name));
    calls.push(params.name);
    return call(params.name, params.arguments);
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    const body = url === 'https://host.invalid/' ? host : url === 'https://view.invalid/' ? html : null;
    if (body) return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
    errors.push('Unexpected URL ' + url);
    return route.abort();
  });
  await page.goto('https://host.invalid/');
  const frame = page.frameLocator('iframe');
  await frame.locator('#canvas-wrap canvas').waitFor();
  await frame.locator('#journal-toggle').click();
  await frame.getByText('还没有冲泡记录', {exact:true}).waitFor();
  const brew = new BrewEngine('keemun');
  brew.addTea(3);
  brew.kettleTemp = 97;
  brew.addWater(120);
  for (let i = 0; i < 200; i++) brew.step(0.1);
  brew.pourToTasting(15);
  const tasting = brew.finishTastingPour();
  const saved = await call('save_tasting', {
    sessionId: before.sessionId, expectedRevision: before.revision, tasting,
  });
  assert.equal(saved.structuredContent.latestTasting.eventId, tasting.eventId);
  await frame.locator('#journal-action').click();
  await frame.getByText('最近同步 · 祁门红茶 第 1 泡', {exact:true}).waitFor();
  assert.equal(await frame.locator('#journal-meta').textContent(),
    '3.0 g · 120 ml · ' + tasting.initTemp.toFixed(1) + ' ℃ · 20 秒');
  assert.deepEqual(await frame.locator('#journal-scores span').allTextContents(),
    tasting.flavors.map(item => item.label + ' ' + item.val));
  assert.ok(calls.includes('read_state') && calls.includes('current_user') && calls.includes('get_latest_tasting'));
  assert.deepEqual(errors, []);
  if (process.env.HOST_SCREENSHOT) await page.screenshot({path:process.env.HOST_SCREENSHOT});
  if (process.env.FULL_HOST === '1') {
    await frame.locator('#journal-close').click();
    const child = page.frames().find(f => f.url() === 'https://view.invalid/');
    const gestures = {
      setViewportSize: v => page.setViewportSize(v), mouse: page.mouse, keyboard: page.keyboard,
      waitForSelector: (...a) => child.waitForSelector(...a),
      evaluate: (...a) => child.evaluate(...a), locator: sel => child.locator(sel),
    };
    const played = await exerciseScene(gestures, {opens: 1});
    await frame.getByText('已同步', {exact:true}).waitFor();
    assert.equal(calls.filter(s => s === 'save_tasting').length, 1);
    const fromTool = (await call('get_latest_tasting')).structuredContent.latestTasting;
    assert.equal(fromTool.teaId, 'longjing');
    assert.notEqual(fromTool.eventId, tasting.eventId);
    assert.deepEqual(played.note.scores,fromTool.flavors.map(f=>[f.label,f.val]));
    assert.equal(parseInt(played.note.meta.match(/水量 (\d+)ml/)[1]),fromTool.totalMl);
    assert.deepEqual(errors,[]);
    console.log('PASS Global test frame · manual pour → host bridge → save_tasting → get_latest_tasting');
  }
  console.log('Offline iframe + MCP Kit OK', calls, await frame.locator('#journal-meta').textContent());
} catch (error) {
  console.error({ calls, errors });
  throw error;
} finally {
  await browser?.close();
  await runtime.close();
}
