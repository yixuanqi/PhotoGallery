export const LONGJING_PRACTICE = {
  temperatureC: 80,
  waterMl: 150,
  defaultInfusionTimeS: 240,
  source: '中国茶叶博物馆玻璃杯冲泡课堂',
  sourceUrl: 'https://z.hangzhou.com.cn/2020/rwwhql/content/content_7731087.htm',
} as const;

export interface PracticeSample {
  leavesAdded: boolean;
  waterMl: number;
  temperatureC: number | null;
  targetTemperatureC?: number;
  infusionTimeS: number | null;
  targetInfusionTimeS: number;
  servedMl: number;
  spillMl?: number;
}

export interface PracticeCriterion {
  id: 'leaves' | 'water' | 'temperature' | 'time' | 'serving';
  label: string;
  status: 'met' | 'adjust' | 'missing';
  actual: string;
  target: string;
  feedback: string;
}

export interface PracticeReport {
  completed: boolean;
  criteria: PracticeCriterion[];
  nextFocus: string;
  disclaimer: string;
}

// These bounds are practice feedback bands around the example and the player's
// chosen time. They are not lab results or limits on acceptable Longjing methods.
const WATER_TOLERANCE_ML = 15;
const TEMPERATURE_TOLERANCE_C = 5;
const SPILL_TOLERANCE_ML = 1;
const MINIMUM_SERVED_SHARE = 0.9;

function recorded(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function format(value: number, unit: string): string {
  return `${Math.round(value * 10) / 10} ${unit}`;
}

export function evaluatePractice(input: PracticeSample): PracticeReport {
  const water = recorded(input.waterMl) ?? 0;
  const spill = recorded(input.spillMl) ?? 0;
  const served = recorded(input.servedMl) ?? 0;
  const temperature = water > 0 ? recorded(input.temperatureC) : null;
  const actualTime = water > 0 ? recorded(input.infusionTimeS) : null;
  const plannedTime = recorded(input.targetInfusionTimeS) || LONGJING_PRACTICE.defaultInfusionTimeS;
  const plannedTemperature = recorded(input.targetTemperatureC) ?? LONGJING_PRACTICE.temperatureC;
  const usingComparison = input.targetTemperatureC !== undefined;
  const timeTolerance = Math.max(5, Math.round(plannedTime * 0.15));
  const waterOnTarget = Math.abs(water - LONGJING_PRACTICE.waterMl) <= WATER_TOLERANCE_ML;
  const temperatureOnTarget = temperature !== null && Math.abs(temperature - plannedTemperature) <= TEMPERATURE_TOLERANCE_C;
  const timeOnTarget = actualTime !== null && Math.abs(actualTime - plannedTime) <= timeTolerance;
  const transferMatches = water > 0 && served <= water + 0.01;
  const mostlyServed = transferMatches && served >= water * MINIMUM_SERVED_SHARE;

  const criteria: PracticeCriterion[] = [
    {
      id: 'leaves', label: '投茶',
      status: input.leavesAdded ? 'met' : 'missing',
      actual: input.leavesAdded ? '已投龙井' : '待投茶', target: '茶叶入杯后再注水',
      feedback: input.leavesAdded ? '龙井已经入杯。' : '把茶荷里的龙井拨进玻璃杯。',
    },
    {
      id: 'temperature', label: '入水温度',
      status: temperature === null ? 'missing' : temperatureOnTarget ? 'met' : 'adjust',
      actual: temperature === null ? '待记录' : format(temperature, '℃'),
      target: `${usingComparison ? '本泡对照' : '课堂示例'}约 ${plannedTemperature} ℃（容差 ±${TEMPERATURE_TOLERANCE_C} ℃）`,
      feedback: temperature === null ? '第一股水入杯时记录温度。' : temperatureOnTarget
        ? `接近${usingComparison ? '本泡对照' : '课堂示例'}的入水温度。`
        : `本次入水${temperature > plannedTemperature ? '偏热' : '偏凉'}，下一杯可试约 ${plannedTemperature} ℃。`,
    },
    {
      id: 'water', label: '注水量',
      status: water === 0 ? 'missing' : waterOnTarget && spill <= SPILL_TOLERANCE_ML ? 'met' : 'adjust',
      actual: `${format(water, 'mL')}${spill > SPILL_TOLERANCE_ML ? ` 入杯，${format(spill, 'mL')} 洒出` : ''}`,
      target: `约 ${LONGJING_PRACTICE.waterMl} mL，水流落入杯内`,
      feedback: water === 0 || spill > SPILL_TOLERANCE_ML ? '先让壶嘴对准玻璃杯，再倾壶。'
        : waterOnTarget ? '入杯水量接近课堂示例。'
        : water < LONGJING_PRACTICE.waterMl ? '入杯水量偏少，下一杯可以再多注一些。' : '入杯水量偏多，下一杯可以提前收壶。',
    },
    {
      id: 'time', label: '浸泡时长',
      status: actualTime === null ? 'missing' : timeOnTarget ? 'met' : 'adjust',
      actual: actualTime === null ? '待出汤' : format(actualTime, '秒'),
      target: `本轮设定 ${plannedTime} 秒（练习容差 ±${timeTolerance} 秒）`,
      feedback: actualTime === null ? '从第一次进水计到开始出汤。' : timeOnTarget
        ? '出汤时间接近本轮设定。'
        : `这杯出汤${actualTime > plannedTime ? '偏晚' : '偏早'}，下一杯可在接近 ${plannedTime} 秒时出汤。`,
    },
    {
      id: 'serving', label: '出汤',
      status: served === 0 ? 'missing' : mostlyServed ? 'met' : 'adjust',
      actual: format(served, 'mL'), target: '将杯中茶汤的大部分倒入品茗杯',
      feedback: served === 0 ? '把玻璃杯里的茶汤倒入品茗杯。' : !transferMatches
        ? '本次入杯量与出汤量记录有差异。'
        : mostlyServed ? '品茗杯已经接到本轮茶汤。' : '玻璃杯中还有较多茶汤，可以继续出汤。',
    },
  ];

  const completed = input.leavesAdded && temperature !== null && actualTime !== null && mostlyServed;
  return {
    completed,
    criteria,
    nextFocus: criteria.find(criterion => criterion.status !== 'met')?.feedback ?? '本轮各项已达成，可以改一个条件再泡一次。',
    disclaimer: '手法反馈依据本轮操作、龙井课堂示例和练习容差。茶汤口感与成分由独立实验解释。',
  };
}
