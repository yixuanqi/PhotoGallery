import { z } from 'zod';

const revision = z.number().int().nonnegative();
const unit = z.number().min(0).max(1);
const x = z.number().min(0).max(4200);
const y = z.number().min(0).max(960);
// 4K 视口的 maxZoom 可为 2160 / 960 + 0.5，超出常规设备上的 2.25。
const zoom = z.number().min(0.42).max(8);
const zone = z.enum(['bay','village','forest','alpine']);
const target = z.enum(['bay','harbor','village','windmill','forest','lake','alpine','overview']);
const season = z.enum(['spring','summer','late-autumn','winter']);
const wonderId = z.string().trim().min(1).max(64);
const unlocked_wonders = z.array(wonderId).max(64);
const narration = z.string().trim().max(160).optional();
const title = z.string().trim().min(1).max(60);
const note = z.string().trim().max(200).optional();
const tags = z.array(z.string().trim().min(1).max(24)).max(6).optional();
const id = z.string().uuid();
const expected_uid = z.string().min(1).max(256).optional();
export const userSchema = z.object({ uid: z.string().min(1), nickname: z.string().optional() });

export const weatherSchema = z.strictObject({
  wind:z.number().min(-1).max(1), rain:unit, fog:unit, temperature:z.number().min(0.12).max(0.95),
});
export const cameraSchema = z.strictObject({ to:target, x, y, zoom });
const weatherPatch = weatherSchema.partial();
const cameraMove = cameraSchema.partial();
const sceneFields = { season, is_night:z.boolean(), weather:weatherSchema, camera:cameraSchema };
export const openSchema = z.strictObject({
  season:season.optional(), is_night:z.boolean().optional(), weather:weatherPatch.optional(),
  camera:cameraMove.optional(), cinema_tour:z.boolean().optional(), narration,
});
export const commandSchema = z.discriminatedUnion('op',[
  z.strictObject({ op:z.literal('set_season'), value:season }),
  z.strictObject({ op:z.literal('set_day_night'), value:z.strictObject({ isNight:z.boolean() }) }),
  z.strictObject({ op:z.literal('set_weather'), value:weatherPatch }),
  z.strictObject({ op:z.literal('camera_move'), value:cameraMove }),
  z.strictObject({ op:z.literal('cinema_tour'), value:z.strictObject({enabled:z.boolean()}) }),
  z.strictObject({ op:z.literal('launch_lanterns') }),
  z.strictObject({ op:z.literal('trigger_lightning') }),
  z.strictObject({ op:z.literal('spawn_cloud'), value:z.strictObject({
    x:x.optional(), y:y.optional(), moisture:unit.optional(), radius:z.number().positive().max(500).optional(),
  }).optional() }),
  z.strictObject({ op:z.literal('toggle_audio'), value:z.strictObject({on:z.boolean()}) }),
  z.strictObject({ op:z.literal('trigger_wonder_preset'), value:z.strictObject({id:wonderId}) }),
  z.strictObject({ op:z.literal('open_postcard'), value:z.strictObject({caption:z.string().max(120).optional()}).optional() }),
]);
export const directSchema = z.strictObject({ steps:z.array(commandSchema).min(1).max(12), narration });
export const syncSchema = z.strictObject({
  ...sceneFields, zone, applied_seq:revision, unlocked_wonders, prosperity:z.number().nonnegative(),
  village_tier:z.number().int().min(0).max(3), reason:z.string().max(100).optional(), expected_uid,
});
export const sceneSchema = syncSchema.omit({expected_uid:true}).extend({ synced_at:z.string() });
export const bookmarkSchema = z.strictObject({
  id, title, ...sceneFields, note, tags, created_at:z.string(), updated_at:z.string().optional(),
});
export const saveSchema = z.strictObject({
  title, ...z.strictObject(sceneFields).partial().shape, note, tags, event_id:id.optional(), expected_uid,
});
export const saveResultSchema = z.object({ bookmark:bookmarkSchema, revision });
export const listSchema = z.strictObject({
  season:season.optional(), query:z.string().trim().max(60).optional(), limit:z.number().int().min(1).max(50).optional(),
});
export const applySchema = z.strictObject({id});
export const editSchema = bookmarkSchema.omit({created_at:true,updated_at:true}).partial().required({id:true});
export const deleteSchema = z.strictObject({ids:z.array(id).min(1).max(50)});
export const guideSchema = z.strictObject({
  zone:z.enum(['all','bay','village','forest','alpine']).optional(),
  status:z.enum(['all','locked','unlocked']).optional(), only_auto_directable:z.boolean().optional(),
});

export const postcardSchema = z.strictObject({ title, season, scene_seq:revision });
export const cardSchema = postcardSchema.extend({ id, created_at:z.string() });
const batchSchema = z.strictObject({ seq:revision, commands:z.array(commandSchema).max(12), narration });
const base = { revision, seq:revision, applied_seq:revision, unlocked_wonders };
export const liveSchema = z.object({
  ...base, uid:userSchema.shape.uid, commands:z.array(commandSchema), narration, latest_bookmark:bookmarkSchema.nullable(),
});
export const stateSchema = z.strictObject({
  ...base, pending:z.array(batchSchema).max(32), scene:sceneSchema.nullable(),
  bookmarks:z.array(bookmarkSchema).max(50),
  recent_postcards:z.array(cardSchema).max(10),
  events:z.array(z.strictObject({id, hash:z.string().length(64)})).max(200),
});
export type AppState = z.infer<typeof stateSchema>;
export type Bookmark = z.infer<typeof bookmarkSchema>;
export type Command = z.infer<typeof commandSchema>;
export type LiveState = z.infer<typeof liveSchema>;
export const initial:AppState = {
  revision:0, seq:0, applied_seq:0, unlocked_wonders:[], pending:[], scene:null, bookmarks:[], events:[], recent_postcards:[],
};
