import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { defineApp } from '@byted-trae/trae-app-kit';
import { getAppRuntime } from '@byted-trae/trae-app-runtime';
import { createApplication } from '@byted-trae/trae-app-runtime/framework';
import inject from 'light-my-request';
import { BrewEngine } from '../shared/brew-v46.js';
import { memoryRpc, testAppOptions } from './server-support.mjs';

// Exercise the real Kit / MCP transport in process. No TCP listener, TRAE
// session, external database or AI model is involved in these tests.
const dist = new URL('../dist/', import.meta.url);
const root = fileURLToPath(dist);
const version = '2025-11-25';

async function client(t, app) {
  const runtime = getAppRuntime(app);
  t.after(() => runtime.close());
  await runtime.ready();
  let sequence = 0;

  async function request(method, params, subject) {
    const id = ++sequence;
    const response = await inject(app, {
      method: 'POST', url: '/__trae_mcp',
      headers: {
        host: 'tea-fixture.invalid',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        'mcp-protocol-version': version,
        // This fixture header is understood only by tests/server-support.mjs.
        ...(subject ? { 'x-test-subject': subject } : {}),
      },
      payload: { id, jsonrpc: '2.0', method, params },
    });
    assert.equal(response.statusCode, 200, response.payload.slice(0, 256));
    const payloads = response.headers['content-type'].includes('text/event-stream')
      ? response.payload.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => JSON.parse(line.slice(5)))
      : [response.json()];
    const event = payloads.find(packet => packet.id === id);
    assert.equal(event?.jsonrpc, '2.0');
    assert.equal(event.error, undefined, event.error?.message);
    return event.result;
  }

  const init = await request('initialize', {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: 'tea-protocol-test', version: '1.0' },
  });
  assert.equal(init.serverInfo.name, 'tea-simulator');
  assert.equal(init.protocolVersion, version);
  const call = (name, args, subject) => request('tools/call', { name, arguments: args }, subject);
  return { request, call };
}

function success(result) {
  assert.ok(!result.isError, result.content?.[0]?.text);
  assert.ok(result.structuredContent);
  return result.structuredContent;
}

test('MCP | built Global and tool panel expose the same v4.6 resource and safe tool visibility', async t => {
  const { request } = await client(t, await createApplication({ root }));
  const { tools } = await request('tools/list', {});
  const byName = Object.fromEntries(tools.map(tool => [tool.name, tool]));
  for (const name of ['open_app', 'read_state', 'save_tasting']) {
    assert.deepEqual(byName[name]._meta.ui.visibility, ['app'], name);
  }
  for (const name of ['show_app', 'get_latest_tasting', 'get_session_state', 'set_brew_params',
    'run_brew_simulation', 'get_run_result']) {
    assert.ok(byName[name]._meta.ui.visibility.includes('model'), name);
  }
  assert.equal(byName.get_latest_tasting.annotations.readOnlyHint, true);
  assert.equal(byName.save_tasting.annotations.readOnlyHint, false);
  const schema = byName.save_tasting.inputSchema;
  assert.deepEqual([...schema.required].sort(), ['expectedRevision', 'sessionId', 'tasting']);
  for (const key of ['teaId', 'grams', 'totalMl', 'initTemp', 'steepSec', 'steepIndex', 'eventId', 'flavors']) {
    assert.ok(schema.properties.tasting.required.includes(key), key);
  }

  const global = byName.open_app._meta;
  const uri = global.ui.resourceUri;
  assert.ok(global['trae/ui'].entrypoints.some(entry => entry.type === 'global'));
  assert.equal(byName.show_app._meta.ui.resourceUri, uri);
  assert.match(uri, /^ui:\/\//);
  const { contents } = await request('resources/read', { uri });
  const resource = contents[0];
  assert.equal(resource.uri, uri);
  assert.match(resource.mimeType, /text\/html;profile=mcp-app/);
  const built = await readFile(new URL('mcp-app.html', dist), 'utf8');
  // TRAE Runtime inserts one origin-scoped base element at resources/read.
  const document = resource.text.replace('<base href="http://tea-fixture.invalid/">', '');
  assert.ok(document === built, 'MCP must return the host artifact');
  assert.ok(built.includes('data-trae-page-entry="host"'));
  assert.match(built, /id="canvas-wrap"/);
  assert.match(built, /id="note-overlay"/);
  assert.doesNotMatch(built, /<script\b[^>]*\bsrc=|cdn\.jsdelivr\.net\/npm\/three@/i);
});

test('MCP | synthetic accounts A and B, 20 s Keemun save → read → retry → stale and invalid calls', async t => {
  const db = memoryRpc();
  const app = await defineApp(testAppOptions(db))(root);
  const { call } = await client(t, app);
  const a = (name, args = {}) => call(name, args, 'viewer-a');
  const b = (name, args = {}) => call(name, args, 'viewer-b');
  assert.equal((await call('get_latest_tasting', {})).isError, true);
  const before = success(await a('open_app'));
  const other = success(await b('read_state'));
  assert.notEqual(before.sessionId, other.sessionId);
  assert.equal(before.latestTasting, null);
  const tea = new BrewEngine('keemun');
  tea.addTea(3);
  tea.kettleTemp = 97;
  tea.addWater(120);
  for (let i = 0; i < 200; i++) tea.step(0.1);
  tea.pourToTasting(15);
  const tasting = tea.finishTastingPour();
  assert.equal(tasting.steepSec, 20);
  const args = { sessionId: before.sessionId, expectedRevision: before.revision, tasting };
  assert.equal((await call('save_tasting', args)).isError, true);
  assert.equal(success(await a('get_latest_tasting')).latestTasting, null);
  const saved = success(await a('save_tasting', args));
  assert.equal(saved.revision, before.revision + 1);
  assert.ok(saved.latestTasting.createdAt);
  const { createdAt, ...reported } = saved.latestTasting;
  assert.deepEqual(reported, tasting);
  const result = await a('get_latest_tasting');
  const latest = success(result);
  assert.deepEqual(latest.latestTasting, saved.latestTasting);
  const summary = result.content[0].text;
  assert.ok(summary.includes('祁门红茶'));
  assert.ok(summary.includes('20 秒'));
  assert.ok(summary.includes(tasting.initTemp.toFixed(1)));
  for (const { label, val } of tasting.flavors) assert.ok(summary.includes(label + val), label);
  const web = await inject(app, {
    method: 'GET', url: '/api/tastings/latest', headers: { 'x-test-subject': 'viewer-a' },
  });
  assert.equal(web.statusCode, 200);
  assert.deepEqual(web.json(), latest);
  assert.equal(success(await a('save_tasting', args)).revision, saved.revision);
  assert.equal((await b('save_tasting', args)).isError, true);
  assert.equal(success(await b('get_latest_tasting')).latestTasting, null);

  const stale = { ...tasting, eventId: 'ac0d09fb-cf50-4f2e-8822-82f0b074e162' };
  assert.equal((await a('save_tasting', { ...args, tasting: stale })).isError, true);
  const invalid = { ...stale, flavors: [] };
  assert.equal((await a('save_tasting', {
    ...args, expectedRevision: saved.revision, tasting: invalid,
  })).isError, true);
  assert.deepEqual(success(await a('get_latest_tasting')), latest);

  tea.startNextSteep(true);
  tea.addWater(100);
  for (let i = 0; i < 240; i++) tea.step(0.1);
  tea.pourToTasting(30);
  const second = tea.finishTastingPour();
  const post = await inject(app, {
    method: 'POST', url: '/api/tastings',
    headers: { 'x-test-subject': 'viewer-a', 'content-type': 'application/json' },
    payload: { ...args, expectedRevision: latest.revision, tasting: second },
  });
  assert.equal(post.statusCode, 200, post.payload.slice(0, 256));
  const after = success(await a('get_latest_tasting'));
  assert.deepEqual(after.latestTasting, post.json().latestTasting);
  assert.equal(after.latestTasting.eventId, second.eventId);
  assert.equal(after.latestTasting.steepIndex, 2);
  assert.equal(after.latestTasting.brewId, tasting.brewId);
  assert.equal(success(await b('get_latest_tasting')).latestTasting, null);
});
