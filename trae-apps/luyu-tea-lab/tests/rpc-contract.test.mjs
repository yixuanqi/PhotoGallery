import assert from 'node:assert/strict';
import test from 'node:test';
import { appOptions, databaseStorage, memoryRpc, sampleTasting } from './server-support.mjs';

test('T08 / managed RPC requires session_id on first INSERT and on CAS UPDATE', async () => {
  const db = memoryRpc();
  const requests = [];
  const storage = databaseStorage('owner', async (fn, args) => {
    if (fn === 'chajing_write_state') {
      const state = args.p_state;
      assert.ok(state.session_id, 'chajing_sessions.session_id NOT NULL (p_state ->> session_id)');
      assert.equal(state.session_id, state.sessionId);
      requests.push([args.p_prev_revision, state.revision, state.session_id]);
    }
    return db.rpc(fn, args);
  });
  const before = await storage.read();
  assert.equal(before.latestTasting, null);
  assert.ok(!('session_id' in before));
  const tasting = sampleTasting();
  const after = await appOptions.tools.save_tasting.run({
    sessionId: before.sessionId, expectedRevision: before.revision, tasting,
  }, { storage });
  assert.deepEqual(requests, [[0, 1, before.sessionId], [1, 2, before.sessionId]]);
  assert.equal(after.latestTasting.eventId, tasting.eventId);
  assert.ok(!('session_id' in after));
  assert.deepEqual(await storage.read(), after);
  assert.equal(requests.length, 2);
});
