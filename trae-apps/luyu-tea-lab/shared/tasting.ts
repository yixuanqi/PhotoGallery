import { z } from 'zod';

// v4.6 固定的教学生成值。推荐时间属于茶类提示，不能当成输入限制。
const flavorLabels = ['鲜爽', '甜润', '香气', '汤感', '苦度', '涩感'] as const;
const flavors = z.array(z.strictObject({
  label: z.enum(flavorLabels),
  val: z.number().int().min(0).max(100),
})).length(flavorLabels.length).refine(
  values => values.every(({ label }, i) => flavorLabels[i] === label),
  '六项风味须与品茗笺的顺序一致。',
);

export const tastingInputSchema = z.strictObject({
  eventId: z.uuidv4(),
  brewId: z.uuidv4(),
  steepIndex: z.number().int().positive(),
  teaId: z.enum(['longjing', 'keemun', 'jasmine']),
  ambientKey: z.enum(['winter', 'spring', 'summer']),
  methodOrder: z.enum(['upper', 'middle', 'lower']).nullable(),
  rinsed: z.boolean(),
  grams: z.number().gt(0.05).max(8),
  // v4.6 的 totalMl 是冲泡杯 (220 ml) 和品茗杯 (165 ml) 的合计。
  totalMl: z.number().int().positive().max(385),
  initTemp: z.number().min(0).max(100),
  steepSec: z.number().int().nonnegative(),
  flavors,
  modelVersion: z.literal('4.6'),
});
export type TastingInput = z.infer<typeof tastingInputSchema>;

export const tastingSchema = tastingInputSchema.extend({ createdAt: z.iso.datetime() });
export type Tasting = z.infer<typeof tastingSchema>;

const sessionId = z.string().min(1).max(128);
const revision = z.number().int().positive();
export const saveTastingSchema = z.strictObject({
  sessionId,
  expectedRevision: revision,
  tasting: tastingInputSchema,
});
export const latestTastingSchema = z.strictObject({
  sessionId,
  revision,
  latestTasting: tastingSchema.nullable(),
});
export type LatestTasting = z.infer<typeof latestTastingSchema>;
