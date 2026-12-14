import { defineApp, getTraeContext, type DefineAppOptions } from '@byted-trae/trae-app-kit';
import { z } from 'zod';
import {
  applySchema, bookmarkSchema, cardSchema, deleteSchema, directSchema, editSchema, guideSchema, initial,
  listSchema, liveSchema, openSchema, postcardSchema, saveResultSchema, saveSchema, sceneSchema, stateSchema,
  syncSchema, userSchema, type AppState,
} from '../shared/schema.js';
import { BusinessError, databaseStorage } from './storage.js';
import {
  applyBookmark, deleteBookmarks, directScene, editBookmark, guide, listBookmarks, live, openValley, saveBookmark,
  savePostcard, sceneReport, sync,
} from './valley.js';
export { BusinessError, databaseStorage } from './storage.js';

function currentUser() {
  try {
    const { uid, nickname } = getTraeContext().user;
    return userSchema.parse({ uid, nickname });
  } catch {
    throw new BusinessError('login_required','请先登录 TRAE。',401);
  }
}

function readJsonBody(req: import('express').Request): unknown {
  if (!req.is('application/json')) throw new BusinessError('bad_type', '请使用 JSON。', 415);
  if (req.body == null) throw new BusinessError('bad_json', '需要 JSON 请求体。');
  if (Buffer.byteLength(JSON.stringify(req.body)) > 8192) {
    throw new BusinessError('body_too_large', '请求过大。', 413);
  }
  return req.body;
}

function sendError(res: import('express').Response, error: unknown) {
  if (error instanceof BusinessError) {
    res.status(error.status).json({ error:error.message, code:error.code });
  } else if (error instanceof z.ZodError) {
    res.status(400).json({ error:'请检查提交的场景参数。', code:'invalid_params' });
  } else {
    res.status(503).json({ error:'山谷服务暂时不可用，请重试。', code:'service_unavailable' });
  }
}

const counter = z.number().int().nonnegative();
const poll = z.strictObject({ since_seq:counter.optional() });
const receipt = z.object({ revision:counter, seq:counter, applied_seq:counter, status:z.enum(['pending','idle']) });
const report = receipt.extend({ scene:sceneSchema.nullable(), latest_bookmark:bookmarkSchema.nullable() });
const listResult = z.object({
  bookmarks:z.array(bookmarkSchema), total_count:counter, revision:counter, recent_postcards:z.array(cardSchema),
});
const guideResult = z.object({
  items:z.array(z.object({
    id:z.string(), name:z.string(), zone:z.string(), bonus:z.boolean(), focusX:z.number(), focusY:z.number(),
    recommendedSeason:z.string(), timeOfDay:z.string(), guide:z.string(), canAutoDirect:z.boolean(), unlocked:z.boolean(),
  })),
  unlocked_count:counter, total_count:counter,
});
const read = { readOnlyHint:true, destructiveHint:false, openWorldHint:false };
const write = { readOnlyHint:false, destructiveHint:false, openWorldHint:false };
const describe = (state: {seq:number, applied_seq:number}) =>
  state.seq > state.applied_seq
    ? `已下发指令 #${state.seq}，客户端只确认至 #${state.applied_seq}。请等待山谷回执，再调用 get_current_scene 核实。`
    : `当前没有待执行的指令。已确认至 #${state.applied_seq}。`;
const receiptMessage = (data:Record<string,unknown>) => describe(receipt.parse(data));

export const appOptions: DefineAppOptions<AppState> = {
  name:'microclimate-valley',
  version:'1.9.8',
  ui:{title:'微气候山谷'},
  state:stateSchema,
  initial,
  storage:context => databaseStorage(context.subject),
  message:state => describe(state) + ` 已收藏 ${state.bookmarks.length} 条场景，解锁 ${state.unlocked_wonders.length} 项奇观。`,
  tools:{
    current_user:{
      description:'读取当前登录的 TRAE 账号与昵称。',
      output:userSchema, annotations:read,
      run:currentUser,
    },
    open_valley:{
      description:'打开微气候山谷，可设置季节、昼夜、天气或镜头。wind 为 -1 到 1，负数向左。rain 和 fog 为 0 到 1，temperature 为 0.12 到 0.95。深秋用 late-autumn。镜头缩放通常为 0.42 到 2.25，位置及缩放由屏幕尺寸限制。已打开时优先用 direct_scene。下发后须用 get_current_scene 确认执行。',
      input:openSchema, annotations:write, ui:true,
      run:(input,{storage}) => openValley(storage,input),
    },
    direct_scene:{
      description:'按顺序调整当前山谷，省略未修改项。例 steps=[{"op":"set_day_night","value":{"isNight":true}},{"op":"set_weather","value":{"fog":0.65,"rain":0.2}}]。wind 为 -1 到 1，rain 和 fog 为 0 到 1，temperature 为 0.12 到 0.95。仅在用户要求时改变镜头。镜头缩放通常为 0.42 到 2.25，按设备限制调整。定点降雨请先 camera_move 再 set_weather。下发不等于已执行，请用 get_current_scene 查回执。',
      input:directSchema, output:receipt, message:receiptMessage, annotations:write,
      run:(input,{storage}) => directScene(storage,input),
    },
    get_current_scene:{
      description:'读取当前账号最后一次由山谷实际同步的场景及镜头、同步时间和最新书签。scene 为 null 时尚无回执。applied_seq 小于 seq 时仍有指令等待执行。请区分当前场景和已存书签。',
      input:z.strictObject({}), output:report, annotations:read,
      run:async (_input,{storage}) => sceneReport(await storage.read()),
    },
    get_live_state:{
      description:'获取本人最近收藏、解锁记录和有序待执行的指令。since_seq 只过滤返回结果，不确认执行。',
      input:poll, output:liveSchema, visibility:['app'], annotations:read,
      run:async (input,{storage}) => live(await storage.read(),currentUser().uid,poll.parse(input).since_seq),
    },
    sync_client_state:{
      description:'页面回传已执行的最大序号、实时天气、精确镜头和奇观进度。',
      input:syncSchema, output:liveSchema, visibility:['app'], annotations:write,
      run:(input,{storage}) => sync(storage,input,currentUser().uid),
    },
    save_climate_bookmark:{
      description:'收藏本人场景。Agent 收藏当前画面时先查 get_current_scene，确认同步后只传 title 与可选 note、tags。页面可直接提交完整快照并在重试时复用同一 UUID event_id。重新打开优先恢复最后一次收藏。',
      input:saveSchema, output:saveResultSchema, annotations:write,
      run:(input,{storage}) => saveBookmark(storage,input,currentUser().uid),
    },
    list_climate_bookmarks:{
      description:'从本人云端书签读取场景，按收藏时间从新到旧，含季节、昼夜、完整天气、精确镜头坐标和缩放。可按标题、备注、标签搜索，limit 默认 20。没有记录时返回空数组。',
      input:listSchema, output:listResult, annotations:read,
      run:(input,{storage}) => listBookmarks(storage,input),
    },
    apply_climate_bookmark:{
      description:'按本人书签 id 下发恢复指令，包含精确镜头，超出当前屏幕范围时自动适配。先 list_climate_bookmarks 取得 id，再用 get_current_scene 核对回执。',
      input:applySchema, output:receipt, message:receiptMessage, annotations:write,
      run:(input,{storage}) => applyBookmark(storage,input),
    },
    update_climate_bookmark:{
      description:'用户要求编辑书签时传 id 与要更新的字段，修改天气或镜头需给出该字段的全部参数。',
      input:editSchema, output:saveResultSchema, annotations:{...write,destructiveHint:true},
      run:(input,{storage}) => editBookmark(storage,input),
    },
    delete_climate_bookmark:{
      description:'仅在用户明确要求删除指定书签后使用。传本人书签 id 数组。',
      input:deleteSchema, output:z.object({ deleted_ids:z.array(z.string()), revision:counter }),
      annotations:{...write,destructiveHint:true},
      run:(input,{storage}) => deleteBookmarks(storage,input),
    },
    list_wonders_guide:{
      description:'查询 24 项奇观的解锁进度、位置与触发方式。自动演示前筛选 only_auto_directable。',
      input:guideSchema, output:guideResult, annotations:read,
      run:(input,{storage}) => guide(storage,input),
    },
    submit_postcard:{
      description:'记录本人最近 10 张明信片的标题、季节和已确认序号，图像仅保留在本机。',
      input:postcardSchema, output:z.object({postcard:cardSchema,revision:counter}), visibility:['app'], annotations:write,
      run:(input,{storage}) => savePostcard(storage,input),
    },
  },
  routes(app,context) {
    const storage = () => context().storage;
    app.use('/api', (_req,res,next) => {
      res.set('Cache-Control','private, no-store');
      next();
    });
    app.get('/api/me', (_req,res) => {
      try { res.json(currentUser()); } catch (error) { sendError(res,error); }
    });
    app.get('/api/live', async (req,res) => {
      try {
        const {uid} = currentUser();
        const since = z.coerce.number().int().nonnegative().optional().parse(req.query.since_seq);
        res.json(live(await storage().read(),uid,since));
      } catch (error) { sendError(res,error); }
    });
    app.post('/api/sync', async (req,res) => {
      try { res.json(await sync(storage(),readJsonBody(req),currentUser().uid)); }
      catch (error) { sendError(res,error); }
    });
    app.post('/api/bookmarks', async (req,res) => {
      try { res.json(await saveBookmark(storage(),readJsonBody(req),currentUser().uid)); }
      catch (error) { sendError(res,error); }
    });
  },
};
export default defineApp(appOptions);
