import { groupKey } from './competition.js';
import { validTrace } from './record.js';
import { SS01 } from './stage.js';

const groups = new Set(['keyboard', 'gamepad'].map(device => groupKey({stage:SS01, speed:3.4}, device)));
const schema = 1;

// Eligibility belongs to the live session. An opponent must also carry one
// complete, internally consistent SS01 result for the requested revision.
export function validPB(key, record) {
  if (!groups.has(key) || record?.key !== key) return false;
  const { elapsedMs, gates, segmentsMs, trajectory } = record;
  if (!Number.isSafeInteger(elapsedMs) || !Array.isArray(gates) ||
      gates.length !== SS01.gates.length - 1 || !Array.isArray(segmentsMs)) return false;
  let last = 0, start = 0, segment = 0;
  for (let i = 0; i < gates.length; i++) {
    const expected = SS01.gates[i+1], hit = gates[i];
    if (hit?.id !== expected.id || !Number.isSafeInteger(hit.atMs) || hit.atMs <= last) return false;
    last = hit.atMs;
    if (expected.kind === 'split' || expected.kind === 'finish') {
      if (segmentsMs[segment++] !== last - start) return false;
      start = last;
    }
  }
  return segment === segmentsMs.length && last === elapsedMs &&
    validTrace(trajectory) && Math.round(trajectory.duration * 1000) === elapsedMs;
}

// Synchronous FNV-1a detects accidental corruption, not intentional edits.
// Awaiting a separate digest task between get and put could close the transaction.
function checksum({key, elapsedMs, gates, segmentsMs, trajectory}) {
  const {version, runId, duration, frames} = trajectory;
  const meta = [schema, key, elapsedMs, gates.map(g => [g.id, g.atMs]), segmentsMs,
    version, runId, duration, frames.length];
  let hash = 2166136261;
  for (const bytes of [new TextEncoder().encode(JSON.stringify(meta)),
    new Uint8Array(frames.buffer, frames.byteOffset, frames.byteLength)]) {
    for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 16777619);
  }
  return hash >>> 0;
}

function transact(key, candidate) {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open('rc-park-rally', 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Rally database upgrade blocked'));
    };
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      if (blocked) request.transaction.abort();
      else request.result.createObjectStore('best');
    };
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (blocked) return;
        const tx = db.transaction('best', candidate ? 'readwrite' : 'readonly');
        const store = tx.objectStore('best');
        const read = store.get(key);
        let best = null, written = false;
        tx.onabort = () => reject(tx.error);
        // A successful put may still be rolled back at commit (e.g. quota).
        tx.oncomplete = () => resolve({best, saved:true, written});
        read.onsuccess = () => {
          try {
            const row = read.result;
            if (row?.schema === schema && validPB(key, row.record) &&
                row.checksum === checksum(row.record)) best = row.record;
            if (!candidate || (best && best.elapsedMs <= candidate.elapsedMs)) return;
            store.put({ schema, record:candidate, checksum:checksum(candidate) }, key);
            best = candidate;
            written = true;
          } catch {
            tx.abort();
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        // close() allows the existing transaction to finish without keeping
        // connections alive across navigation, retries or schema upgrades.
        db.close();
      }
    };
  });
}

export function createPBStore() {
  return {
    async load(key) {
      if (!groups.has(key)) return null;
      try { return (await transact(key, null)).best; }
      catch { return null; }
    },
    async submit(key, record) {
      try {
        // Snapshot before yielding. A retry must not mutate a pending write.
        const candidate = structuredClone(record);
        if (validPB(key, candidate)) return await transact(key, candidate);
      } catch { /* Storage is optional. The session keeps its valid in-memory best. */ }
      return {best:null, saved:false, written:false};
    }
  };
}
