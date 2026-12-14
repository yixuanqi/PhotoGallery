import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  applySchema, deleteSchema, directSchema, editSchema, guideSchema, listSchema, openSchema, postcardSchema,
  saveSchema, syncSchema, type AppState, type Bookmark, type Command, type LiveState,
} from '../shared/schema.js';
import { WONDER_RECIPES } from '../shared/wonders.js';
import { BusinessError, mutate, type Storage } from './storage.js';

const now = () => new Date().toISOString();
function verifyAccount(uid: string, expected?: string) {
  if (expected !== undefined && uid !== expected) {
    throw new BusinessError('account_changed', '登录账号已切换，请重新打开山谷。', 409);
  }
}

export function live(state: AppState, uid: string, since = 0): LiveState {
  const batches = state.pending.filter(batch => batch.seq > Math.max(since, state.applied_seq));
  const narration = batches.filter(batch => batch.narration).at(-1)?.narration;
  return {
    uid, revision:state.revision, seq:state.seq, applied_seq:state.applied_seq,
    unlocked_wonders:state.unlocked_wonders, commands:batches.flatMap(batch => batch.commands),
    ...(narration ? {narration} : {}), latest_bookmark:state.bookmarks[0] ?? null,
  };
}

export async function sync(storage: Storage, raw: unknown, uid: string) {
  const {expected_uid, ...input} = syncSchema.parse(raw);
  verifyAccount(uid, expected_uid);
  const state = await mutate(storage, draft => {
    if (input.applied_seq > draft.seq) {
      throw new BusinessError('invalid_receipt', '回执序号超出已下发的指令。', 409);
    }
    // 落后的回执不回滚镜头，也不消除后续尚未执行的指令。
    if (input.applied_seq < draft.applied_seq) return false;
    const known = new Set([...draft.unlocked_wonders, ...input.unlocked_wonders]);
    draft.unlocked_wonders = WONDER_RECIPES.filter(recipe => known.has(recipe.id)).map(recipe => recipe.id);
    draft.scene = { ...input, unlocked_wonders:draft.unlocked_wonders, synced_at:now() };
    draft.applied_seq = input.applied_seq;
    draft.pending = draft.pending.filter(batch => batch.seq > input.applied_seq);
    return true;
  });
  return live(state, uid);
}

function queue(draft: AppState, commands: Command[], narration?: string) {
  if (!commands.length && !narration) return false;
  if (draft.pending.length >= 32) {
    throw new BusinessError('queue_full', '请先打开山谷，等待现有指令执行完成。', 409);
  }
  for (const command of commands) {
    if (command.op === 'trigger_wonder_preset' &&
        !WONDER_RECIPES.some(item => item.id === command.value.id && item.canAutoDirect)) {
      throw new BusinessError('invalid_wonder', '请用 list_wonders_guide 查找支持自动演示的奇观。');
    }
    if ((command.op === 'set_weather' && !Object.keys(command.value).length) ||
        (command.op === 'camera_move' && !Object.keys(command.value).length)) {
      throw new BusinessError('empty_command', '请输入需要更改的天气参数或镜头位置。');
    }
  }
  draft.pending.push({ seq:++draft.seq, commands, narration });
  return true;
}

function delivery(state: AppState) {
  return {
    revision:state.revision, seq:state.seq, applied_seq:state.applied_seq,
    status:state.seq > state.applied_seq ? 'pending' : 'idle',
  };
}

function sceneCommands(input: z.infer<typeof openSchema>) {
  const commands:Command[] = [];
  if (input.season) commands.push({ op:'set_season', value:input.season });
  if (input.is_night !== undefined) commands.push({ op:'set_day_night', value:{isNight:input.is_night} });
  // 引擎在 camera.targetX 附近降雨，须先设置镜头位置。direct_scene 保留调用方的顺序。
  if (input.camera) commands.push({ op:'camera_move', value:input.camera });
  if (input.weather) commands.push({ op:'set_weather', value:input.weather });
  if (input.cinema_tour !== undefined) commands.push({ op:'cinema_tour', value:{enabled:input.cinema_tour} });
  return commands;
}

export async function openValley(storage: Storage, raw: unknown) {
  const input = openSchema.parse(raw);
  return mutate(storage, draft => queue(draft, sceneCommands(input), input.narration));
}
export async function directScene(storage: Storage, raw: unknown) {
  const input = directSchema.parse(raw);
  return delivery(await mutate(storage, draft => queue(draft, input.steps, input.narration)));
}
export function sceneReport(state: AppState) {
  return { ...delivery(state), scene:state.scene, latest_bookmark:state.bookmarks[0] ?? null };
}

function bookmarkById(state: AppState, id: string): Bookmark {
  const bookmark = state.bookmarks.find(item => item.id === id);
  if (!bookmark) throw new BusinessError('not_found', '当前账号没有这条书签。', 404);
  return bookmark;
}

export async function saveBookmark(storage: Storage, raw: unknown, uid: string) {
  const { event_id, expected_uid, ...input } = saveSchema.parse(raw);
  verifyAccount(uid, expected_uid);
  const id = event_id ?? randomUUID();
  // 只对规范化后的有效输入计算摘要。重试时即使场景已变化也返回原书签。
  const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const state = await mutate(storage, draft => {
    const event = draft.events.find(item => item.id === id);
    if (event) {
      if (event.hash !== hash) throw new BusinessError('event_conflict', '该保存编号已用于另一场景。', 409);
      bookmarkById(draft, id);
      return false;
    }
    if (draft.bookmarks.length >= 50) {
      throw new BusinessError('bookmarks_full', '已有 50 条书签，请先整理收藏。', 409);
    }
    const complete = input.season && input.is_night !== undefined && input.weather && input.camera;
    if (!complete && draft.seq > draft.applied_seq) {
      throw new BusinessError('scene_pending', '请在山谷完成天气和镜头更新后再收藏。', 409);
    }
    const season = input.season ?? draft.scene?.season;
    const is_night = input.is_night ?? draft.scene?.is_night;
    const weather = input.weather ?? draft.scene?.weather;
    const camera = input.camera ?? draft.scene?.camera;
    if (!season || is_night === undefined || !weather || !camera) {
      throw new BusinessError('scene_unavailable','尚未收到完整场景，请打开山谷并等待同步。', 409);
    }
    draft.bookmarks.unshift({ ...input, id, season, is_night, weather, camera, created_at:now() });
    draft.events.unshift({ id, hash });
    if (draft.events.length > 200) {
      // 永远保留现存书签的幂等记录。额外缓存近期已删除的编号，避免迟到的重试将其还原。
      const active = new Set(draft.bookmarks.map(item => item.id));
      for (let i = draft.events.length - 1; i >= 0; i--) {
        if (!active.has(draft.events[i].id)) {
          draft.events.splice(i, 1);
          break;
        }
      }
    }
    return true;
  });
  return { bookmark:bookmarkById(state, id), revision:state.revision };
}

export async function listBookmarks(storage: Storage, raw: unknown) {
  const {season,query,limit} = listSchema.parse(raw);
  const state = await storage.read();
  const matching = state.bookmarks.filter(item =>
    (!season || item.season === season) && (!query || [item.title, item.note, ...(item.tags ?? [])]
      .some(text => text?.toLowerCase().includes(query.toLowerCase()))));
  return {
    bookmarks:matching.slice(0, limit ?? 20), total_count:matching.length, recent_postcards:state.recent_postcards,
    revision:state.revision,
  };
}
export async function applyBookmark(storage: Storage, raw: unknown) {
  const {id} = applySchema.parse(raw);
  return delivery(await mutate(storage, draft => queue(draft, sceneCommands(bookmarkById(draft,id)))));
}
export async function editBookmark(storage: Storage, raw: unknown) {
  const {id, ...changes} = editSchema.parse(raw);
  if (!Object.keys(changes).length) throw new BusinessError('empty_patch','请指定要更新的字段。');
  const state = await mutate(storage, draft => {
    Object.assign(bookmarkById(draft,id), changes, {updated_at:now()});
    return true;
  });
  return {bookmark:bookmarkById(state,id), revision:state.revision};
}
export async function deleteBookmarks(storage: Storage, raw: unknown) {
  const {ids} = deleteSchema.parse(raw);
  const selected = new Set(ids);
  const state = await mutate(storage, draft => {
    for (const id of selected) bookmarkById(draft, id);
    draft.bookmarks = draft.bookmarks.filter(item => !selected.has(item.id));
    return true;
  });
  return {deleted_ids:[...selected], revision:state.revision};
}
export async function guide(storage: Storage, raw: unknown) {
  const query = guideSchema.parse(raw);
  const unlocked = new Set((await storage.read()).unlocked_wonders);
  const items = WONDER_RECIPES.filter(item =>
    (!query.zone || query.zone === 'all' || item.zone === query.zone) &&
    (!query.only_auto_directable || item.canAutoDirect) &&
    (!query.status || query.status === 'all' || (query.status === 'unlocked') === unlocked.has(item.id))
  ).map(item => ({...item, unlocked:unlocked.has(item.id)}));
  return {items, unlocked_count:unlocked.size, total_count:WONDER_RECIPES.length};
}
export async function savePostcard(storage: Storage, raw: unknown) {
  const input = postcardSchema.parse(raw);
  const postcard = {...input, id:randomUUID(), created_at:now()};
  const state = await mutate(storage, draft => {
    if (input.scene_seq > draft.applied_seq) throw new BusinessError('invalid_scene','该画面还未确认。');
    draft.recent_postcards.unshift(postcard);
    draft.recent_postcards = draft.recent_postcards.slice(0, 10);
    return true;
  });
  return {postcard, revision:state.revision};
}
