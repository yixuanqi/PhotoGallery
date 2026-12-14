import { z } from 'zod';
import { tastingSchema } from './tasting.js';
import { computeEngineeringLedger, lookupDengEvidence } from './brew.js';

const dengObservationSchema = z.object({
  observationId: z.string(),
  sample: z.string(),
  analyte: z.string(),
  analyteZh: z.string(),
  changePercent: z.number(),
});

const evidenceSchema = z.object({
  evidenceMode: z.enum(['published_observation', 'no_direct_observation']),
  role: z.enum(['baseline_endpoint', 'target_endpoint', 'none']),
  sourceId: z.string(),
  doi: z.string(),
  citation: z.string(),
  methodNote: z.string(),
  paperNote: z.string(),
  note: z.string(),
  observations: z.array(dengObservationSchema),
});

const ledgerSchema = z.object({
  label: z.literal('engineering_quality_ledger'),
  labelZh: z.string(),
  disclaimer: z.string(),
  heatDoseIndexCMin: z.number(),
  nominalExtractionFraction: z.number(),
});

const runResultSchema = z.object({
  evidence: evidenceSchema,
  ledger: ledgerSchema,
});

export const runRecordSchema = z.object({
  runId: z.string(),
  runIndex: z.number().int().min(1),
  sessionId: z.string(),
  temperatureC: z.number(),
  infusionTimeS: z.number().int(),
  revisionAtRun: z.number().int().min(1),
  createdAtIso: z.string(),
  result: runResultSchema,
});
export type BrewRun = z.infer<typeof runRecordSchema>;

export const stateSchema = z.object({
  sessionId: z.string().min(1),
  temperatureC: z.number().min(50).max(100),
  infusionTimeS: z.number().int().min(30).max(1800),
  revision: z.number().int().min(1),
  runCounter: z.number().int().min(0),
  lastRunId: z.string().nullable(),
  runs: z.array(runRecordSchema).max(20),
  // V7 的旧 JSON 没有品茗记录。保留旧对照列表和修订号，首次写入时再扩展。
  latestTasting: tastingSchema.nullable().default(null),
  tastingEventIds: z.array(z.uuidv4()).max(32).optional(),
});
export type AppState = z.infer<typeof stateSchema>;

export const userSchema = z.object({
  uid: z.string(),
  nickname: z.string().optional(),
});
export type CurrentUser = z.infer<typeof userSchema>;

export const initial: AppState = {
  sessionId: 'chajing-longjing-p1',
  temperatureC: 70,
  infusionTimeS: 240,
  revision: 1,
  runCounter: 0,
  lastRunId: null,
  runs: [],
  latestTasting: null,
};

export function buildRun(
  sessionId: string,
  runIndex: number,
  temperatureC: number,
  infusionTimeS: number,
  revisionAtRun: number,
): BrewRun {
  return {
    runId: `run-${String(runIndex).padStart(4, '0')}-${sessionId}`,
    runIndex,
    sessionId,
    temperatureC,
    infusionTimeS,
    revisionAtRun,
    createdAtIso: new Date().toISOString(),
    result: {
      evidence: lookupDengEvidence(temperatureC, infusionTimeS),
      ledger: computeEngineeringLedger(temperatureC, infusionTimeS),
    },
  };
}
