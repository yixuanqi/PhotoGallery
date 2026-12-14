/**
 * 陆羽·茶境 P1：确定性对照计算与教学证据查表。
 *
 * 边界（对应 research/TEA_SCIENCE_PHASE1.md）：
 * - 证据只收录 DENG2025 龙井 70→100℃ / 240 秒两端点的已核对相对变化观测。
 * - 其他温度/时长不补造观测，只返回 no_direct_observation 与端点提示。
 * - 工程质量账本是明确标注的确定性指数，不是拟合浓度，不表示实测含量。
 */

export interface DengObservation {
  observationId: string;
  sample: string;
  analyte: string;
  analyteZh: string;
  changePercent: number;
}

export const DENG_SOURCE = {
  sourceId: 'DENG2025',
  doi: '10.1016/j.fochx.2025.102635',
  citation: 'Deng 等，2025，Food Chemistry: X 28, 102635',
  conditions: { baselineTemperatureC: 70, targetTemperatureC: 100, timeS: 240 },
  methodNote: '固定 4 分钟浸泡；感官为 9 名训练评审员 QDA（0–10 标尺），咖啡碱与总儿茶素为 HPLC。数值为相对基线 70℃ 端点的百分比变化。',
} as const;

export const DENG_OBSERVATIONS: DengObservation[] = [
  { observationId: 'deng-pl-bitter', sample: '优质龙井 PL', analyte: 'bitterness_score_change', analyteZh: '苦味评分', changePercent: 33.25 },
  { observationId: 'deng-pl-astringent', sample: '优质龙井 PL', analyte: 'astringency_score_change', analyteZh: '涩感评分', changePercent: 36.72 },
  { observationId: 'deng-sl-bitter', sample: '标准龙井 SL', analyte: 'bitterness_score_change', analyteZh: '苦味评分', changePercent: 64.92 },
  { observationId: 'deng-sl-astringent', sample: '标准龙井 SL', analyte: 'astringency_score_change', analyteZh: '涩感评分', changePercent: 99.98 },
  { observationId: 'deng-sl-caffeine', sample: '标准龙井 SL', analyte: 'caffeine_concentration_change', analyteZh: '咖啡碱浓度', changePercent: 60.08 },
  { observationId: 'deng-sl-catechin', sample: '标准龙井 SL', analyte: 'total_catechin_concentration_change', analyteZh: '总儿茶素浓度', changePercent: 51.31 },
];

export type EvidenceMode = 'published_observation' | 'no_direct_observation';

export interface EvidenceLookup {
  evidenceMode: EvidenceMode;
  role: 'baseline_endpoint' | 'target_endpoint' | 'none';
  sourceId: string;
  doi: string;
  citation: string;
  methodNote: string;
  paperNote: string;
  note: string;
  observations: DengObservation[];
}

export function lookupDengEvidence(temperatureC: number, infusionTimeS: number): EvidenceLookup {
  const base = {
    sourceId: DENG_SOURCE.sourceId,
    doi: DENG_SOURCE.doi,
    citation: DENG_SOURCE.citation,
    methodNote: DENG_SOURCE.methodNote,
    paperNote: '边界说明：原论文（DENG2025）设置了 70/80/90/100℃ 四档温度对照；本应用只收录 70℃ 与 100℃、240 秒两端点的定量比较，80/90℃ 及其他时长没有已核对的直接观测。',
  };
  if (temperatureC === DENG_SOURCE.conditions.baselineTemperatureC && infusionTimeS === DENG_SOURCE.conditions.timeS) {
    return {
      ...base,
      evidenceMode: 'published_observation',
      role: 'baseline_endpoint',
      note: '当前条件正是 DENG2025 对照的基线端点（70℃、240 秒），全部百分比变化以它为基准。',
      observations: [],
    };
  }
  if (temperatureC === DENG_SOURCE.conditions.targetTemperatureC && infusionTimeS === DENG_SOURCE.conditions.timeS) {
    return {
      ...base,
      evidenceMode: 'published_observation',
      role: 'target_endpoint',
      note: '以下为论文报告的相对基线（70℃、240 秒）百分比变化，仅对 100℃/240 秒端点有效。',
      observations: DENG_OBSERVATIONS,
    };
  }
  return {
    ...base,
    evidenceMode: 'no_direct_observation',
    role: 'none',
    note: `DENG2025 仅提供 70℃ 与 100℃、240 秒两端点对照；${temperatureC}℃/${infusionTimeS} 秒没有直接观测。教学对照请把会话设为 70 或 100℃ 并运行 240 秒。`,
    observations: [],
  };
}

export interface EngineeringLedger {
  label: 'engineering_quality_ledger';
  labelZh: string;
  disclaimer: string;
  heatDoseIndexCMin: number;
  nominalExtractionFraction: number;
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/**
 * 明确标注的工程质量账本：确定性、未标定、禁止按实测浓度解读。
 * heatDoseIndexCMin = (T − 25) × 分钟数，单位 ℃·min。
 * nominalExtractionFraction = 1 − exp(−t/240)，240 秒为名义时间常数，仅作时间进度示意。
 */
export function computeEngineeringLedger(temperatureC: number, infusionTimeS: number): EngineeringLedger {
  return {
    label: 'engineering_quality_ledger',
    labelZh: '工程质量账本（确定性、未标定）',
    disclaimer: '以下两个指数仅用于确定性验证与教学示意，不是拟合结果，不得当作实测浓度或精度分数。',
    heatDoseIndexCMin: round((temperatureC - 25) * (infusionTimeS / 60), 2),
    nominalExtractionFraction: round(1 - Math.exp(-infusionTimeS / 240), 4),
  };
}
