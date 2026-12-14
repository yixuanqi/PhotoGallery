// In-process transport tests. Neither a listening socket nor a TRAE credential is required.
import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

async function loadServer() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../server/main.ts', import.meta.url))],
    platform: 'node', target: 'node20', format: 'esm', bundle: true,
    packages: 'external', write: false,
  });
  const artifact = new URL('../node_modules/.tea-server-' + randomUUID() + '.mjs', import.meta.url);
  await writeFile(artifact, outputFiles[0].contents, { flag: 'wx' });
  try {
    return await import(artifact.href);
  } finally {
    await unlink(artifact);
  }
}

export const { appOptions, databaseStorage, BusinessError } = await loadServer();

export function sampleTasting(overrides = {}) {
  return {
    eventId: randomUUID(), brewId: randomUUID(), steepIndex: 1, teaId: 'keemun',
    ambientKey: 'spring', methodOrder: 'lower', rinsed: true,
    grams: 3, totalMl: 120, initTemp: 91.2, steepSec: 20, modelVersion: '4.6',
    flavors: ['鲜爽', '甜润', '香气', '汤感', '苦度', '涩感']
      .map((label, i) => ({ label, val: 20 + i })),
    ...overrides,
  };
}

// Mirror the two primary RPCs and their compare-and-swap semantics in memory.
export function memoryRpc() {
  const records = new Map();
  async function rpc(fn, body) {
    const subject = body.p_subject;
    const previous = records.get(subject);
    if (fn === 'chajing_read_state') return structuredClone(previous ?? null);
    if (fn !== 'chajing_write_state') throw Error('Unknown RPC: ' + fn);
    if ((previous?.revision ?? 0) !== body.p_prev_revision) {
      throw new BusinessError('revision_conflict', 'revision_conflict', 409);
    }
    records.set(subject, structuredClone(body.p_state));
    return structuredClone(body.p_state);
  }
  return { records, rpc };
}

// Test identities are confined to this helper. The packaged factory uses context.subject.
export function testAppOptions(db, subject) {
  return {
    ...appOptions,
    storage: ctx => databaseStorage(subject ?? ctx.request.get('x-test-subject'), db.rpc),
  };
}
