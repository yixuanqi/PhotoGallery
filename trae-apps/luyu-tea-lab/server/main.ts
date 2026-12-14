import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { defineApp, getTraeContext, type AppStorage, type DefineAppOptions } from '@byted-trae/trae-app-kit';
import { buildRun, initial, runRecordSchema, stateSchema, userSchema, type AppState, type BrewRun } from '../shared/schema.js';
import { latestTastingSchema, saveTastingSchema, type LatestTasting, type Tasting } from '../shared/tasting.js';

// ---- 托管数据库访问：仅后端读取平台注入的 TRAE_MANAGED_DATABASES ----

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

export function databaseStorage(subject: string | undefined, rpc = callDatabaseRpc): AppStorage<AppState> {
  // 工具发现可能早于登录。实际读写都须验证身份，杜绝共享的 “undefined” 账号。
  function identity() {
    if (!subject?.trim()) throw new BusinessError('login_required', '请先登录 TRAE。', 401);
    return subject;
  }
  const database: AppStorage<AppState> = {
    async read() {
      const state = await rpc('chajing_read_state', { p_subject: identity() });
      if (state == null) return initial;
      return stateSchema.parse(state);
    },
    async save(state) {
      const saved = await rpc('chajing_write_state', {
        p_subject: identity(),
        p_prev_revision: state.revision - 1,
        // The managed RPC indexes p_state ->> 'session_id'. Keep the public
        // sessionId too, and derive both names from the same verified state.
        p_state: { ...state, session_id: state.sessionId },
      });
      const parsed = stateSchema.parse(saved);
      if (parsed.revision !== state.revision || parsed.sessionId !== state.sessionId ||
          !isDeepStrictEqual(parsed.latestTasting, state.latestTasting) ||
          !isDeepStrictEqual(parsed.tastingEventIds, state.tastingEventIds)) {
        throw new BusinessError('storage_mismatch', '品茗记录未能完整保存，请重读核对。', 502);
      }
      return parsed;
    },
  };
  // 让 Kit 内置 read_state/open_app 也获得真实会话编号，再进行首次出汤写入。
  return { read: () => ensureSessionId(database), save: database.save };
}

const setBrewParamsInput = z.object({
  temperatureC: z.number().min(50).max(100),
  infusionTimeS: z.number().int().min(30).max(1800).default(240),
  expectedRevision: z.number().int().min(1),
});
const getRunInput = z.object({ runId: z.string().min(1) });

const currentUser = () =>
  userSchema.parse({ uid: getTraeContext().user.uid, nickname: getTraeContext().user.nickname });

export class BusinessError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) {
    super(message);
  }
}

/**
 * 旧龙井文献对照的写入保留原实例内排队逻辑。
 * 跨实例和新版品茗记录均依赖数据库对修订号进行原子校验。
 */
let writeChain: Promise<unknown> = Promise.resolve();
function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

/**
 * 会话 ID 生成：默认模板值仅在「已核验用户的存储范围」内首次访问时替换为随机 ID，
 * 因此不同账号各有独立 sessionId；runId 由 sessionId 派生，两端（Web/宿主）一致。
 */
const TEMPLATE_SESSION_ID = initial.sessionId;
async function ensureSessionId(storage: AppStorage<AppState>): Promise<AppState> {
  const state = await storage.read();
  if (state.sessionId !== TEMPLATE_SESSION_ID || state.revision !== 1 || state.runCounter !== 0) {
    return state;
  }
  try {
    return await storage.save({ ...state, sessionId: `chajing-${randomUUID()}` });
  } catch (error) {
    if (error instanceof BusinessError && error.code === 'revision_conflict') {
      const existing = await storage.read();
      if (existing.sessionId !== TEMPLATE_SESSION_ID) return existing;
    }
    throw error;
  }
}

// ---- 业务服务层：MCP 工具与同源 HTTP 路由共用同一实现 ----

async function doGetState(storage: AppStorage<AppState>): Promise<AppState> {
  return storage.read();
}

async function doSetParams(storage: AppStorage<AppState>, rawInput: unknown): Promise<AppState> {
  const input = setBrewParamsInput.parse(rawInput);
  return withWriteLock(async () => {
    const state = await storage.read();
    if (state.revision !== input.expectedRevision) {
      throw new BusinessError(
        'revision_conflict',
        `revision_conflict: 请求基于 r${input.expectedRevision}，当前修订号为 r${state.revision}；请先读状态再用新修订号重试。`,
        409,
      );
    }
    return storage.save({
      ...state,
      temperatureC: input.temperatureC,
      infusionTimeS: input.infusionTimeS,
      revision: state.revision + 1,
    });
  });
}

async function doRunSimulation(storage: AppStorage<AppState>): Promise<AppState> {
  return withWriteLock(async () => {
    const state = await storage.read();
    const runIndex = state.runCounter + 1;
    const run = buildRun(state.sessionId, runIndex, state.temperatureC, state.infusionTimeS, state.revision + 1);
    const runs = [run, ...state.runs].slice(0, 20);
    return storage.save({
      ...state,
      runCounter: runIndex,
      lastRunId: run.runId,
      runs,
      revision: state.revision + 1,
    });
  });
}

async function doGetRun(storage: AppStorage<AppState>, rawInput: unknown): Promise<BrewRun> {
  const { runId } = getRunInput.parse(rawInput);
  const state = await storage.read();
  const run = state.runs.find(item => item.runId === runId);
  if (!run) {
    throw new BusinessError('run_not_found', `run_not_found: 会话 ${state.sessionId} 中没有 runId=${runId}。`, 404);
  }
  return run;
}

// v4.6 品茗笺与旧龙井文献对照共用账号修订号，互不覆盖对方记录。
async function doGetLatestTasting(storage: AppStorage<AppState>): Promise<LatestTasting> {
  const { sessionId, revision, latestTasting } = await storage.read();
  return { sessionId, revision, latestTasting };
}

function conflict(): never {
  throw new BusinessError('revision_conflict', 'revision_conflict: 记录已更新，请重新读取。', 409);
}

function isReplay(state: AppState, input: ReturnType<typeof saveTastingSchema.parse>) {
  if (state.sessionId !== input.sessionId) {
    throw new BusinessError('session_changed', 'session_changed: 账号或会话发生变化，请重新打开茶席。', 409);
  }
  const latest = state.latestTasting;
  if (latest?.eventId === input.tasting.eventId) {
    const { createdAt, ...stored } = latest;
    if (!isDeepStrictEqual(stored, input.tasting)) {
      throw new BusinessError('event_conflict', 'event_conflict: 同一编号对应的冲泡数据不一致。', 409);
    }
    return true;
  }
  return false;
}

async function doSaveTasting(storage: AppStorage<AppState>, rawInput: unknown): Promise<AppState> {
  const input = saveTastingSchema.parse(rawInput);
  const { tasting, expectedRevision } = input;
  const state = await storage.read();
  // 确认回执可能丢失。识别同一出汤事件后再判断修订号是否过期。
  if (isReplay(state, input)) return state;
  const ids = state.tastingEventIds ?? [];
  if (state.revision !== expectedRevision || ids.includes(tasting.eventId)) conflict();
  const latest = state.latestTasting;
  if (latest && latest.brewId === tasting.brewId && latest.steepIndex > tasting.steepIndex) conflict();
  try {
    return await storage.save({
      ...state,
      revision: state.revision + 1,
      latestTasting: { ...tasting, createdAt: new Date().toISOString() },
      tastingEventIds: [tasting.eventId, ...ids].slice(0, 32),
    });
  } catch (error) {
    // 跨实例并发重试时仅确认同一事件。其他事件的冲突留给页面重读，禁止用新修订号强行覆盖。
    if (error instanceof BusinessError && error.code === 'revision_conflict') {
      const fresh = await storage.read();
      if (isReplay(fresh, input)) return fresh;
    }
    throw error;
  }
}

const names = { longjing: '明前龙井', keemun: '祁门红茶', jasmine: '茉莉银针' };
function describeTasting(cup: Tasting | null) {
  if (!cup) return '暂无已同步的出汤记录。请先手动泡茶、出汤，确认同步后再复盘。';
  const scores = cup.flavors.map(({ label, val }) => label + val).join('、');
  return `最近同步的品茗笺（教学仿真，${cup.createdAt}）｜${names[cup.teaId]} 第 ${cup.steepIndex} 泡，` +
    `${cup.grams.toFixed(1)} g、${cup.totalMl} ml、模拟入水 ${cup.initTemp.toFixed(1)} ℃、浸泡 ${cup.steepSec} 秒，${scores}。`;
}

function readJsonBody(req: import('express').Request): unknown {
  // TRAE 已用 express.json (64 KiB) 读取请求。此处再监听 end 会导致正常 POST 挂起。
  if (!req.is('application/json')) throw new BusinessError('bad_type', '请使用 JSON。', 415);
  if (req.body == null) throw new BusinessError('bad_json', '需要 JSON 请求体。');
  if (Number(req.get('content-length')) > 4096 || Buffer.byteLength(JSON.stringify(req.body)) > 4096) {
    throw new BusinessError('body_too_large', '请求过大。', 413);
  }
  return req.body;
}

function sendBusinessError(res: import('express').Response, error: unknown) {
  if (error instanceof BusinessError) {
    res.status(error.status).json({ error: error.message, code: error.code });
    return;
  }
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: '参数校验失败', code: 'invalid_params' });
    return;
  }
  const message = error instanceof Error ? error.message : String(error);
  const status = message.includes('verified account') ? 401 : 500;
  res.status(status).json({ error: status === 401 ? '请重新登录。' : '茶境服务暂时不可用。', code: 'business_error' });
}

export const appOptions: DefineAppOptions<AppState> = {
  name: 'tea-simulator',
  version: '0.4.6',
  ui: { title: '陆羽·茶境' },
  state: stateSchema,
  initial,
  // 持久存储：TRAE 托管数据库（Site 绑定注入生产凭据），按已验证主体分域 + 事务 CAS revision。
  storage(context) {
    return databaseStorage(context.subject);
  },
  message: state =>
    describeTasting(state.latestTasting) +
    ` 独立龙井文献对照参数为 ${state.temperatureC} ℃、${state.infusionTimeS} 秒，最近运行 ${state.lastRunId ?? '无'}，修订号 r${state.revision}。`,
  tools: {
    get_latest_tasting: {
      description: '读取当前账号最近已同步的一杯茶及六项模拟风味。分析刚才一杯或建议下一泡时先读取此结果，无记录时引导出汤。',
      visibility: ['model', 'app'],
      input: z.strictObject({}),
      output: latestTastingSchema,
      message: result => describeTasting(latestTastingSchema.parse(result).latestTasting),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      run: (_input, { storage }) => doGetLatestTasting(storage),
    },
    save_tasting: {
      description: '由三维茶席在有效出汤结束后提交品茗笺。',
      visibility: ['app'],
      input: saveTastingSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      run: (input, { storage }) => doSaveTasting(storage, input),
    },
    current_user: {
      description: '读取当前已认证的 TRAE 账号（uid 与昵称）。',
      output: userSchema,
      annotations: { readOnlyHint: true, destructiveHint: false },
      run: currentUser,
    },
    get_session_state: {
      description:
        '读取会话及龙井文献对照参数，复盘手动出汤请用 get_latest_tasting。返回 sessionId、水温、浸泡时长、修订号、最近运行编号与已存运行列表。首次访问会在当前账号存储范围内生成独立 sessionId。',
      input: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run(_input, { storage }) {
        return doGetState(storage);
      },
    },
    set_brew_params: {
      description:
        '仅按要求设置独立龙井文献对照参数，不改变三维茶席：水温 50–100℃、浸泡 30–1800 秒。expectedRevision 与当前修订号不一致时报 revision_conflict。写操作在实例内串行执行。',
      input: setBrewParamsInput,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        return doSetParams(storage, input);
      },
    },
    run_brew_simulation: {
      description:
        '仅按要求运行独立龙井文献对照，不代表最近出汤：返回工程质量账本指数（明确标注、非实测）与 DENG2025 龙井教学对照（仅 70/100℃、240 秒端点有已发表观测；原论文设 70/80/90/100℃ 四档，80/90℃ 未收录定量数据）。生成新的 runId 并写入会话。',
      input: z.object({}),
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(_input, { storage }) {
        return doRunSimulation(storage);
      },
    },
    get_run_result: {
      description: '按 runId 读回独立龙井文献对照结果：参数快照、确定性账本与证据对照。',
      input: getRunInput,
      output: runRecordSchema,
      message: rawRun => {
        const run = runRecordSchema.parse(rawRun);
        return (
          `${run.runId}：水温 ${run.temperatureC}℃、浸泡 ${run.infusionTimeS} 秒（r${run.revisionAtRun} 时运行）；` +
          `热暴露指数 ${run.result.ledger.heatDoseIndexCMin} ℃·min；证据模式 ${run.result.evidence.evidenceMode}。`
        );
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run(input, { storage }) {
        return doGetRun(storage, input);
      },
    },
  },
  routes(app, context) {
    const storage = () => context().storage;
    app.use('/api', (_req, res, next) => {
      res.set('Cache-Control', 'private, no-store');
      next();
    });
    app.get('/api/me', (_req, res) => {
      try {
        res.json(currentUser());
      } catch {
        res.status(401).json({ code: 'login_required', error: '请先登录 TRAE。' });
      }
    });
    app.get('/api/tastings/latest', async (_req, res) => {
      try {
        res.json(await doGetLatestTasting(storage()));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
    app.post('/api/tastings', async (req, res) => {
      try {
        res.json(await doSaveTasting(storage(), readJsonBody(req)));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
    app.get('/api/state', async (_req, res) => {
      try {
        res.json(await doGetState(storage()));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
    app.post('/api/params', async (req, res) => {
      try {
        res.json(await doSetParams(storage(), readJsonBody(req)));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
    app.post('/api/run', async (req, res) => {
      try {
        res.json(await doRunSimulation(storage()));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
    app.get('/api/runs/:runId', async (req, res) => {
      try {
        res.json(await doGetRun(storage(), { runId: req.params.runId }));
      } catch (error) {
        sendBusinessError(res, error);
      }
    });
  },
};

export default defineApp(appOptions);
