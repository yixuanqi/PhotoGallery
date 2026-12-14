import { isDeepStrictEqual } from 'node:util';
import { type AppStorage } from '@byted-trae/trae-app-kit';
import { type AppState, initial, stateSchema } from '../shared/schema.js';

export class BusinessError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) {
    super(message);
  }
}

interface ManagedDatabase {
  url: string;
  anon_key: string;
  token: string;
}

function getDatabase(alias: string, environmentName = 'TRAE_MANAGED_DATABASES'): ManagedDatabase {
  const raw = process.env[environmentName];
  if (!raw) {
    throw new BusinessError('database_unconfigured', `${environmentName} is unavailable`, 500);
  }
  let payload: { version?: unknown; databases?: Array<Record<string, unknown>> };
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new BusinessError('database_invalid', `${environmentName} is invalid JSON`, 500);
  }
  if (payload?.version !== 1 || !Array.isArray(payload.databases)) {
    throw new BusinessError('database_invalid', `Unsupported ${environmentName} payload`, 500);
  }
  const matches = payload.databases.filter(item => item?.alias === alias);
  if (matches.length !== 1) {
    throw new BusinessError('database_missing', `Database alias is unavailable: ${alias}`, 500);
  }
  const database = matches[0];
  for (const field of ['url', 'anon_key', 'token'] as const) {
    if (typeof database[field] !== 'string' || (database[field] as string).length === 0) {
      throw new BusinessError('database_invalid', `Database binding is missing ${field}`, 500);
    }
  }
  return database as unknown as ManagedDatabase;
}

async function callDatabaseRpc(fn: string, body: Record<string, unknown>): Promise<unknown> {
  const database = getDatabase('primary');
  const target = new URL(`/rest/v1/rpc/${fn}`, database.url);
  const response = await fetch(target, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      apikey: database.anon_key,
      Authorization: `Bearer ${database.token}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 409) {
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (payload?.message?.startsWith('revision_conflict')) {
        throw new BusinessError(
          'revision_conflict',
          'revision_conflict: 数据库事务检测到修订号已变化或会话已存在，请重新读取状态后重试。',
          409,
        );
      }
    }
    throw new BusinessError('database_error', `Database RPC ${fn} failed: HTTP ${response.status}`, 500);
  }
  return response.json();
}


export type Storage = AppStorage<AppState>;

export function databaseStorage(subject: string | undefined, rpc = callDatabaseRpc): Storage {
  // 工具发现可在登录前发生。首次读取或保存时必须已有宿主验证的 subject。
  function identity() {
    if (!subject?.trim()) throw new BusinessError('login_required', '请先登录 TRAE。', 401);
    return subject;
  }
  return {
    async read() {
      const state = await rpc('valley_read_state', { p_subject: identity() });
      return state === null ? structuredClone(initial) : stateSchema.parse(state);
    },
    async save(state) {
      const owner = identity();
      const value: AppState = JSON.parse(JSON.stringify(stateSchema.parse(state)));
      const saved = await rpc('valley_write_state', {
        p_subject: owner, p_prev_revision: value.revision - 1, p_state: value,
      });
      if (!isDeepStrictEqual(saved, value)) {
        throw new BusinessError('storage_mismatch', '云端写入结果与提交内容不符，请重新读取。', 502);
      }
      return value;
    },
  };
}

// 只重试明确被数据库拒绝的版本冲突。每次基于新状态重新检查回执和幂等键。
export async function mutate(storage: Storage, change: (state: AppState) => boolean) {
  for (let attempt = 0; ; attempt++) {
    const state = await storage.read();
    if (!change(state)) return state;
    state.revision += 1;
    try {
      return await storage.save(state);
    } catch (error) {
      if (!(error instanceof BusinessError && error.code === 'revision_conflict') || attempt >= 4) throw error;
    }
  }
}
