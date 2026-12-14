import { DENG_SOURCE, lookupDengEvidence } from './brew.js';

export type TemperatureDirection = 'increase' | 'similar' | 'decrease' | 'unsure';
export type TemperatureMetric = 'bitterness' | 'astringency';
export type TemperaturePrediction = Record<TemperatureMetric, TemperatureDirection>;
export type NextCupChoice = 'less-bitter-astringent' | 'try-higher-temperature';

const { baselineTemperatureC, targetTemperatureC, timeS } = DENG_SOURCE.conditions;
const studyGroup = '标准龙井 SL';
const studySource = {
  citation: DENG_SOURCE.citation,
  url: `https://doi.org/${DENG_SOURCE.doi}`,
  locator: '§2.1–2.4 冲泡与评审方法，§3.2.1 苦涩评分变化',
} as const;

export const TEMPERATURE_LESSON = {
  sample: studyGroup,
  water: '同一用水协议（论文材料表列纯水）',
  infusionTimeS: timeS,
  baselineTemperatureC,
  comparisonTemperatureC: targetTemperatureC,
  prompt: `把水温从 ${baselineTemperatureC} ℃ 提到 ${targetTemperatureC} ℃，这份龙井的苦味和涩感会怎么变？`,
  controls: '两杯各取同批标准龙井，沿用同一用水协议，都浸泡 240 秒。对照只改水温。',
  source: studySource,
} as const;

export const TEMPERATURE_DIRECTIONS = [
  { value: 'increase', label: '更明显' },
  { value: 'similar', label: '差不多' },
  { value: 'decrease', label: '更轻' },
  { value: 'unsure', label: '还不确定' },
] as const satisfies ReadonlyArray<{ value: TemperatureDirection; label: string }>;

export const NEXT_CUP_CHOICES = [
  { value: 'less-bitter-astringent', label: '试一杯苦涩较轻的 70 ℃' },
  { value: 'try-higher-temperature', label: '试一杯高温对照 100 ℃' },
] as const satisfies ReadonlyArray<{ value: NextCupChoice; label: string }>;

const sensoryMetrics = [
  { metric: 'bitterness', analyte: 'bitterness_score_change' },
  { metric: 'astringency', analyte: 'astringency_score_change' },
] as const;

export interface TemperatureLessonRow {
  metric: TemperatureMetric;
  label: string;
  changePercent: number;
  observedDirection: Exclude<TemperatureDirection, 'unsure'>;
  prediction: TemperatureDirection;
  predictionFeedback: string;
}

export function revealTemperatureLesson(prediction: TemperaturePrediction) {
  const evidence = lookupDengEvidence(targetTemperatureC, timeS);
  const rows: TemperatureLessonRow[] = [];
  for (const { metric, analyte } of sensoryMetrics) {
    const result = evidence.observations.find(item => item.sample === studyGroup && item.analyte === analyte);
    if (!result) continue;
    const observedDirection = result.changePercent > 0 ? 'increase' : result.changePercent < 0 ? 'decrease' : 'similar';
    const chosen = prediction[metric];
    const directionLabel = TEMPERATURE_DIRECTIONS.find(option => option.value === observedDirection)!.label;
    const predictionFeedback = chosen === 'unsure'
      ? `实验中，这项${directionLabel}。`
      : chosen === observedDirection ? '你的预测与本组观测一致。' : `对照结果显示，这项${directionLabel}。`;
    rows.push({ metric, label: result.analyteZh, changePercent: result.changePercent, observedDirection, prediction: chosen, predictionFeedback });
  }
  const hasPair = rows.length === sensoryMetrics.length;
  return {
    rows,
    summary: hasPair
      ? `同一标准龙井茶样浸泡 ${timeS} 秒，${targetTemperatureC} ℃ 端点的苦味和涩感评分都比 ${baselineTemperatureC} ℃ 高。`
      : '当前只有部分评审指标可用。可先查看原论文的温度对照。',
    limits: [
      '这些数值是 9 位训练评审员评分相对 70 ℃ 的百分比变化。',
      '本课只展示标准龙井 70 ℃ 和 100 ℃、240 秒这一对端点。80 ℃、其他茶样与家庭用水的结果需要相应条件的数据。',
      '论文未报告茶水比。两杯的选择取决于你想体验的味道。',
    ],
    source: studySource,
  };
}

export function chooseNextCup(choice: NextCupChoice) {
  const lower = choice === 'less-bitter-astringent';
  return {
    temperatureC: lower ? baselineTemperatureC : targetTemperatureC,
    infusionTimeS: timeS,
    rationale: lower
      ? '这组实验中，70 ℃ 端点的苦味和涩感评分较低。实泡时另取同款新茶叶，用同样的水，固定浸泡 240 秒，再比较自己的感受。'
      : '100 ℃ 是本课的高温对照。两杯各取同批新茶叶，用同样的水，固定浸泡 240 秒，实泡时比较水温造成的差异。',
  };
}
