import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { defineApp } from '@byted-trae/trae-app-kit';
import { getAppRuntime } from '@byted-trae/trae-app-runtime';
import inject from 'light-my-request';
import { BrewEngine } from '../shared/brew-v46.js';
import {
  appOptions, databaseStorage, memoryRpc, sampleTasting, testAppOptions,
} from './server-support.mjs';

const snapshot = '/api/tastings';
const latest = snapshot + '/latest';
const requestBody = (state, tasting = sampleTasting()) => ({
  sessionId: state.sessionId, expectedRevision: state.revision, tasting,
});

// Drive the actual Kit middleware and routes without binding a TCP port.
async function createFixture(t, db = memoryRpc(), options = testAppOptions(db)) {
  const app = await defineApp(options)(fileURLToPath(new URL('../dist/', import.meta.url)));
  const runtime = getAppRuntime(app);
  t.after(() => runtime.close());
  await runtime.ready();
  async function request(url, payload, subject = 'A', status = 200, type = 'application/json') {
    const res = await inject(app, {
      method: payload === undefined ? 'GET' : 'POST', url, payload, timeout: 3000,
      headers: { 'content-type': type, ...(subject ? { 'x-test-subject': subject } : {}) },
    });
    assert.equal(res.statusCode, status, url + ' ' + res.payload.slice(0, 256));
    assert.match(res.headers['cache-control'], /no-store/);
    return res.json();
  }
  return { request, db };
}

test('T04–05 / HTTP exact 20 s Keemun record survives application recreation and reads as the same cup', async t => {
  const { request, db } = await createFixture(t);
  const before = await request(latest);
  assert.equal(before.latestTasting, null);
  assert.equal(before.revision, 1);
  assert.notEqual(before.sessionId, appOptions.initial.sessionId);
  const engine = new BrewEngine('keemun', 'winter');
  engine.addTea(3);
  engine.kettleTemp = 98;
  engine.addWater(150);
  for (let n = 0; n < 400; n++) engine.step(0.05);
  engine.pourToTasting(80);
  const cup = engine.finishTastingPour();
  assert.equal(cup.steepSec, 20);
  const saved = await request(snapshot, requestBody(before, cup));
  const { createdAt, ...record } = saved.latestTasting;
  assert.equal(new Date(createdAt).toISOString(), createdAt);
  assert.deepEqual(record, cup);
  const reopened = await createFixture(t, db);
  assert.deepEqual(await reopened.request(latest), {
    ...before, revision: before.revision + 1, latestTasting: saved.latestTasting,
  });
  assert.deepEqual(await reopened.request('/api/state'), saved);
});

test('T06–07 / concurrent retries, conflicting event IDs and late pours never replace a newer cup', async t => {
  const { request } = await createFixture(t);
  const before = await request(latest);
  const event = requestBody(before);
  const [first, retry] = await Promise.all([request(snapshot, event), request(snapshot, event)]);
  assert.deepEqual(first, retry);
  assert.equal(first.revision, before.revision + 1);
  const altered = { ...event, tasting: { ...event.tasting, grams: 5 } };
  assert.equal((await request(snapshot, altered, 'A', 409)).code, 'event_conflict');
  const second = await request(snapshot, requestBody(first,
    sampleTasting({ brewId: event.tasting.brewId, steepIndex: 2 })));
  assert.equal(second.revision, first.revision + 1);
  for (const late of [
    event, requestBody(second, event.tasting), requestBody(second, sampleTasting({ brewId: event.tasting.brewId })),
  ]) {
    assert.equal((await request(snapshot, late, 'A', 409)).code, 'revision_conflict');
    assert.deepEqual(await request('/api/state'), second);
  }
  const renewed = await request(snapshot, requestBody(second));
  assert.equal(renewed.latestTasting.steepIndex, 1);
  assert.notEqual(renewed.latestTasting.brewId, second.latestTasting.brewId);
});

test('T08 / forced compare-and-swap collision across storage instances permits exactly one distinct write', async () => {
  const db = memoryRpc();
  const a = databaseStorage('A', db.rpc);
  const b = databaseStorage('A', db.rpc);
  const [s1, s2] = await Promise.all([a.read(), b.read()]);
  assert.deepEqual(s1, s2);
  const save = appOptions.tools.save_tasting.run;
  const attempts = await Promise.allSettled([save(requestBody(s1), { storage: a }), save(requestBody(s2), { storage: b })]);
  assert.equal(attempts.filter(o => o.status === 'fulfilled').length, 1);
  assert.equal(attempts.find(o => o.status === 'rejected').reason.code, 'revision_conflict');
  assert.equal((await a.read()).revision, 2);
  const same = requestBody(await a.read());
  const responses = await Promise.all([save(same, { storage: a }), save(same, { storage: b })]);
  assert.deepEqual(responses[0], responses[1]);
  assert.equal((await b.read()).revision, 3);
});

test('T08 / V7 JSON without tasting fields, historical run retrieval and independent 240 s comparison', async t => {
  const { request, db } = await createFixture(t);
  const first = await request('/api/run', {});
  const old = structuredClone(first);
  delete old.latestTasting;
  delete old.tastingEventIds;
  db.records.set('A', old);
  const loaded = await request('/api/state');
  assert.deepEqual(loaded, first);
  const saved = await request(snapshot, requestBody(loaded));
  assert.deepEqual(await request('/api/runs/' + first.lastRunId), first.runs[0]);
  assert.deepEqual(saved.runs, first.runs);
  const settings = { expectedRevision: saved.revision, temperatureC: 100 };
  await request('/api/params', { ...settings, infusionTimeS: 20 }, 'A', 400);
  await request('/api/params', { ...settings, infusionTimeS: 240 });
  const run = await request('/api/run', {});
  assert.equal(run.runs[0].result.evidence.role, 'target_endpoint');
  assert.equal(run.runs[0].infusionTimeS, 240);
  assert.deepEqual(run.latestTasting, saved.latestTasting);
  assert.deepEqual(run.runs[1], first.runs[0]);
  assert.deepEqual(await request(snapshot, requestBody(loaded, savedWithoutTimestamp(saved))), run);
});

function savedWithoutTimestamp(state) {
  const { createdAt, ...cup } = state.latestTasting;
  return cup;
}

test('T10 / production configuration ignores synthetic test identities and refuses anonymous access', async t => {
  const { request } = await createFixture(t, undefined, appOptions);
  await request('/api/state', undefined, 'forged', 401);
  await request(latest, undefined, 'forged', 401);
  await request(snapshot, requestBody(appOptions.initial), 'forged', 401);
  await request('/api/me', undefined, 'forged', 401);
});

test('T11 / reject invalid or oversized snapshots before data changes', async t => {
  const { request } = await createFixture(t);
  const original = await request('/api/state');
  const event = requestBody(original);
  for (const patch of [
    { eventId: 'invalid' }, { grams: 0 }, { grams: 9 }, { steepSec: -2 }, { initTemp: null },
    { totalMl: 386 }, { steepIndex: 0 }, { ambientKey: 'autumn' }, { modelVersion: '5' },
    { methodOrder: 'unknown' }, { teaId: 'unknown' }, { createdAt: new Date().toISOString() },
    { flavors: event.tasting.flavors.slice(1) }, { flavors: [...event.tasting.flavors].reverse() },
    { flavors: event.tasting.flavors.map(f => ({ ...f, val: 101 })) },
  ]) {
    const bad = requestBody(original, { ...event.tasting, ...patch });
    assert.equal((await request(snapshot, bad, 'A', 400)).code, 'invalid_params');
  }
  await request(snapshot, { ...event, subject: 'B' }, 'A', 400);
  await request(snapshot, { ...event, field: 'x'.repeat(5000) }, 'A', 413);
  await request(snapshot, JSON.stringify(event), 'A', 415, 'text/plain');
  assert.deepEqual(await request('/api/state'), original);
});

test('T11 / storage roundtrip silently dropping new fields is a failure, never a success', async () => {
  const db = memoryRpc();
  const storage = databaseStorage('A', async (fn, args) => {
    const result = await db.rpc(fn, args);
    if (result?.latestTasting) delete result.latestTasting;
    return result;
  });
  const input = requestBody(await storage.read());
  await assert.rejects(appOptions.tools.save_tasting.run(input, { storage }), { code: 'storage_mismatch' });
});

test('T12 / independent account state, history and stale session rejection after switching accounts', async t => {
  const { request, db } = await createFixture(t);
  const a0 = await request('/api/run', {}, 'A');
  const first = await request(snapshot, requestBody(a0), 'A');
  const b0 = await request(latest, undefined, 'B');
  assert.equal(b0.latestTasting, null);
  assert.notEqual(first.sessionId, b0.sessionId);
  await request('/api/runs/' + first.lastRunId, undefined, 'B', 404);
  const foreign = await request(snapshot, requestBody(a0), 'B', 409);
  assert.equal(foreign.code, 'session_changed');
  const other = await request(snapshot, requestBody(b0, sampleTasting({ teaId: 'jasmine' })), 'B');
  assert.equal(other.latestTasting.teaId, 'jasmine');
  assert.deepEqual(await request('/api/state', undefined, 'A'), first);
  assert.deepEqual([...db.records.keys()], ['A', 'B']);
});
