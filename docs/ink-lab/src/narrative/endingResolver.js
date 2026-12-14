// Phase 0: 三份独立官案铁证去重、终局抉择单一真源、动态弹窗与结局文案拼装
// 严格保证：假粮袋仅作引子不独立加证；玄墨丙七与值夜簿不计入官案铁证；文案绝不虚构未获证物或已死盟友。

import {
  BOSS_STATES,
  REGIONAL_BOSS_SPECS,
  getAlliedRegionalBosses,
  normalizeBossStates,
} from './bossStateMachine.js';

export const INDEPENDENT_EVIDENCE_IDS = Object.freeze([
  'north_stele_list',
  'south_canal_ledger',
  'east_granary_ledger',
]);

export const INDEPENDENT_EVIDENCE_SPECS = Object.freeze({
  north_stele_list: Object.freeze({
    id: 'north_stele_list',
    title: '北碑流民名录',
    factKey: 'read_north_stele',
    proves: '当年闭关清野后被刮去姓名的失踪流民',
    epilogueClause: '北荒残碑上被刮去姓名的流民名录',
    forbiddenIfMissingTokens: Object.freeze(['流民名录', '北碑名录', '北荒残碑']),
  }),
  south_canal_ledger: Object.freeze({
    id: 'south_canal_ledger',
    title: '南渠押运底册',
    factKey: 'read_canal_ledger',
    proves: '押运队当年将人与赈粮秘密带过水门的去向',
    epilogueClause: '枯河暗渠检修廊查获的押运底册',
    forbiddenIfMissingTokens: Object.freeze(['押运底册', '南渠底册']),
  }),
  east_granary_ledger: Object.freeze({
    id: 'east_granary_ledger',
    title: '东仓朱印粮账',
    factKey: 'found_real_granary_vault',
    leadFactKeys: Object.freeze(['found_red_sand_sacks']),
    proves: '谁签发了调粮文书并将真米倒卖入私库',
    epilogueClause: '焚粮地下官仓盖有京师私印的朱印粮账',
    forbiddenIfMissingTokens: Object.freeze(['朱印粮账', '京师私印', '真米账簿']),
  }),
});

/** 将各类线索/事实映射到独立铁证来源 ID（非独立铁证一律返回 null） */
const FACT_TO_EVIDENCE_SOURCE = Object.freeze({
  read_north_stele: 'north_stele_list',
  north_stele_list: 'north_stele_list',

  read_canal_ledger: 'south_canal_ledger',
  south_canal_ledger: 'south_canal_ledger',

  found_real_granary_vault: 'east_granary_ledger',
  east_granary_ledger: 'east_granary_ledger',

  // 明确不独立计证的线索（显式留空以防误用）：
  // found_red_sand_sacks -> 东仓调查引子，指向地下官仓原账
  // read_temple_watchlog -> 孤台裴骁留命质问线索
  // read_cave_well_names -> 主角「玄墨丙七」身世揭示线索
});

function hasFact(facts, key) {
  if (!facts) return false;
  if (typeof facts.has === 'function') return Boolean(facts.has(key));
  return Boolean(facts[key]);
}

function setFact(facts, key, value = true) {
  if (!facts) return;
  if (typeof facts.set === 'function') facts.set(key, value);
  else facts[key] = value;
}

/**
 * 记录调查事件并返回规范化结果。
 * - 若为东仓假粮袋（found_red_sand_sacks），仅标记引子，不增加铁证来源；
 * - 若为三份官案铁证之一，按来源 ID 去重计一次。
 */
export function recordInvestigationClue({ clueKey, facts, evidenceSources }) {
  setFact(facts, clueKey, true);
  const srcSet = new Set(Array.isArray(evidenceSources) ? evidenceSources : []);
  const mappedId = FACT_TO_EVIDENCE_SOURCE[clueKey] || null;

  if (clueKey === 'found_red_sand_sacks') {
    setFact(facts, 'east_granary_lead_found', true);
    return {
      isIndependentProof: false,
      addedNewProof: false,
      sourceId: null,
      leadForSourceId: 'east_granary_ledger',
      evidenceSources: sanitizeEvidenceSources(Array.from(srcSet), facts),
    };
  }

  let addedNewProof = false;
  if (mappedId && !srcSet.has(mappedId)) {
    srcSet.add(mappedId);
    addedNewProof = true;
  }

  return {
    isIndependentProof: Boolean(mappedId),
    addedNewProof,
    sourceId: mappedId,
    leadForSourceId: null,
    evidenceSources: sanitizeEvidenceSources(Array.from(srcSet), facts),
  };
}

/**
 * 归一化独立铁证列表（幂等去重，兼容从 worldFacts 与显式 evidenceSources 合并，
 * 过滤掉假粮袋、值夜簿、玄墨丙七死士牌等非独立铁证）。
 */
export function sanitizeEvidenceSources(rawSources = [], facts = null) {
  const out = new Set();
  if (Array.isArray(rawSources)) {
    for (const item of rawSources) {
      const mapped = FACT_TO_EVIDENCE_SOURCE[item];
      if (mapped) out.add(mapped);
    }
  }
  if (facts) {
    for (const id of INDEPENDENT_EVIDENCE_IDS) {
      const spec = INDEPENDENT_EVIDENCE_SPECS[id];
      if (hasFact(facts, spec.factKey) || hasFact(facts, id)) {
        out.add(id);
      }
    }
  }
  return INDEPENDENT_EVIDENCE_IDS.filter((id) => out.has(id));
}

/**
 * 终局抉择唯一判定函数（弹窗与结局共享）：
 * - 始终可选 'slay'（立斩玄墨）
 * - 取得 >= 2 份独立铁证 OR >= 2 名存活区域首领结盟，可选 'expose'（碎印开仓 · 昭雪天下）
 */
export function evaluateEndingEligibility({ bossStates, facts = null, evidenceSources = [] }) {
  const normBoss = normalizeBossStates(bossStates);
  const proofs = sanitizeEvidenceSources(evidenceSources, facts);
  const allies = getAlliedRegionalBosses(normBoss);
  const canExpose = proofs.length >= 2 || allies.length >= 2;
  const knowsIdentity = hasFact(facts, 'read_cave_well_names');
  const hasLaoChen = hasFact(facts, 'laochen_pass_given');
  const hasEastLeadOnly = hasFact(facts, 'found_red_sand_sacks') && !proofs.includes('east_granary_ledger');

  return {
    proofs,
    proofCount: proofs.length,
    allies,
    allyCount: allies.length,
    canExpose,
    availableChoices: canExpose ? ['expose', 'slay'] : ['slay'],
    knowsIdentity,
    hasLaoChen,
    hasEastLeadOnly,
  };
}

/** 构建谢无咎败阵后的终局抉择弹窗数据（严禁引用未查证物或已亡盟友） */
export function buildFinalChoiceModalData({ bossStates, facts = null, evidenceSources = [] }) {
  const evalRes = evaluateEndingEligibility({ bossStates, facts, evidenceSources });
  const { proofs, allies, canExpose, knowsIdentity } = evalRes;

  const speechLines = [];
  if (knowsIdentity) {
    speechLines.push('谢无咎单膝跪于碎砖之间，冷笑出声：“玄墨丙七……当年雪溪没能淹死你，反叫你带着十七具枯骨的债一路杀进总坛。”');
  } else {
    speechLines.push('谢无咎单膝跪于碎砖之间，官帽崩落：“三百两悬赏终究引来了沉沙谷最后一条漏网之鱼……可你以为斩了我，朝堂便会干净吗？”');
  }

  if (proofs.length > 0 && allies.length > 0) {
    const proofNames = proofs.map((id) => INDEPENDENT_EVIDENCE_SPECS[id].title).join('、');
    const allyNames = allies.map((id) => REGIONAL_BOSS_SPECS[id].name).join('、');
    speechLines.push(`“……${proofNames}竟都落进了你手里，连${allyNames}也肯替你作证。好，动手罢——趁夜斩我泄愤，还是把这桩大案掀给天下人看？”`);
  } else if (proofs.length > 0) {
    const proofNames = proofs.map((id) => INDEPENDENT_EVIDENCE_SPECS[id].title).join('、');
    speechLines.push(`“……你竟翻出了${proofNames}。动手罢，这凉州总坛的账，今晚便由你手中横刀落笔。”`);
  } else if (allies.length > 0) {
    const allyNames = allies.map((id) => REGIONAL_BOSS_SPECS[id].name).join('、');
    speechLines.push(`“……连${allyNames}都站到了你那边。动手罢，是孤刀断仇，还是当众叫他们开口对质？”`);
  } else {
    speechLines.push('“你既孤身而来，手无文书、身无旁证——动手罢，今晚这笔血账便用刀了结。”');
  }

  const options = [];
  if (canExpose) {
    const basisDesc = proofs.length >= 2 && allies.length >= 2
      ? '凭铁证与诸路人证当众昭雪沉沙旧案'
      : proofs.length >= 2
        ? '当众公之于众已查获的官案铁证'
        : '召来存活故人当众对质作证，昭雪沉沙旧案';
    options.push({
      choice: 'expose',
      label: `【碎印开仓 · 昭雪天下】震碎玄墨都督印，${basisDesc}`,
    });
  }
  options.push({
    choice: 'slay',
    label: '【立斩玄墨 · 血债血偿】亲手斩落谢无咎，以刀了结沉沙旧仇',
  });

  return {
    eligibility: evalRes,
    title: '总坛终局 · 谢无咎待决',
    speech: speechLines.join('\n\n'),
    options,
  };
}

export const OUTER_REALM_ECHO_SPECS = Object.freeze([
  Object.freeze({
    id: 'liuqinglan',
    factKey: 'boss_liuqinglan_defeated',
    epilogueClause: '南岭苍翠雨林毒瘴既散，碧渊百草重荣',
  }),
  Object.freeze({
    id: 'chile_windlord',
    factKey: 'boss_chile_defeated',
    epilogueClause: '西漠敕勒长风归寂，古牧商道重开',
  }),
  Object.freeze({
    id: 'thunder_lord',
    factKey: 'boss_thunder_defeated',
    epilogueClause: '紫电雷台九霄息怒，引雷古庙重归宁静',
  }),
]);

/**
 * 结算最终结局文案与状态（严格校验 choice 合法性，动态拼装真实证物、存活盟友证词与外域因果回响）。
 */
export function resolveEnding({ choice, bossStates, facts = null, evidenceSources = [] }) {
  const evalRes = evaluateEndingEligibility({ bossStates, facts, evidenceSources });
  const { proofs, allies, canExpose, knowsIdentity, hasLaoChen } = evalRes;

  if (choice !== 'slay' && choice !== 'expose') {
    throw new Error(`Invalid ending choice: ${choice}`);
  }
  if (choice === 'expose' && !canExpose) {
    throw new Error('Cannot choose expose ending without >= 2 independent proofs or >= 2 allied bosses');
  }

  const lines = [];
  const proofClauses = proofs.map((id) => INDEPENDENT_EVIDENCE_SPECS[id].epilogueClause);
  const allyClauses = allies.map((id) => REGIONAL_BOSS_SPECS[id].allyWorldEffects.epilogueLine);
  const outerEchoClauses = OUTER_REALM_ECHO_SPECS
    .filter((sp) => hasFact(facts, sp.factKey))
    .map((sp) => sp.epilogueClause);

  if (choice === 'expose') {
    if (proofClauses.length > 0 && allyClauses.length > 0) {
      lines.push(`你一刀震碎谢无咎怀中玄墨都督印，当着满城弃械戍卒与百姓之面，亮出${proofClauses.join('与')}，并由诸路亲历者当众对质。`);
    } else if (proofClauses.length > 0) {
      lines.push(`你一刀震碎谢无咎怀中玄墨都督印，当着满城弃械戍卒与百姓之面，将${proofClauses.join('与')}公之于众，铁证如山。`);
    } else {
      const allyNames = allies.map((id) => REGIONAL_BOSS_SPECS[id].name).join('、');
      lines.push(`你一刀震碎谢无咎怀中玄墨都督印；虽未集齐官府文书，${allyNames}挺身立于阶前，以亲历证词当众揭穿沉沙闭关换粮始末。`);
    }

    if (allyClauses.length > 0) {
      lines.push(`${allyClauses.join('；')}。`);
    }
    if (outerEchoClauses.length > 0) {
      lines.push(`四方外域亦随之传讯：${outerEchoClauses.join('；')}。`);
    }
    if (hasLaoChen) {
      lines.push('归乡枪卒老陈凭路引连夜东归凉州，终于见到了久别的闺女。');
    }
    if (knowsIdentity) {
      lines.push('沉沙谷十七死士与「玄墨丙七」之名终得正名。破晓天光洒满官仓，你拾起旧斗笠，独自步入无边风沙。');
    } else {
      lines.push('破晓天光洒满官仓，沉沙冤案终得昭雪。你拾起旧斗笠，仍作行于风沙间的无名侠客。');
    }
  } else {
    lines.push('血月散尽，玄墨大都督谢无咎伏诛于横刀之下，凉州镇抚总坛的长夜就此终结。');
    if (proofClauses.length > 0) {
      lines.push(`你怀中尚留着${proofClauses.join('与')}，只待后人再拾旧案。`);
    }
    if (allyClauses.length > 0) {
      lines.push(`${allyClauses.join('；')}。`);
    }
    if (outerEchoClauses.length > 0) {
      lines.push(`行路所过外域亦有余响：${outerEchoClauses.join('；')}。`);
    }
    if (hasLaoChen) {
      lines.push('老陈凭路引连夜东归凉州，终于见到了久别的闺女。');
    }
    if (knowsIdentity) {
      lines.push('你替沉沙谷十七位同袍祭过最后一杯烈酒，收起「玄墨丙七」旧牌，在破晓微光中独自离城。');
    } else {
      lines.push('你收刀入鞘，在破晓微光中独步出城，此行只留孤刀断仇之名。');
    }
  }

  const endType = choice === 'expose' ? 'expose_justice' : 'slay_vengeance';
  const endingBranch = choice === 'expose'
    ? ((proofs.length >= 2 && allies.length >= 2) || outerEchoClauses.length >= 1 ? 'true_scroll' : 'expose_scroll')
    : (proofs.length === 0 && allies.length === 0 ? 'lone_blade' : 'ink_fragment');
  const scrollMeta = {
    true_scroll: { scrollTitle: '真结局 · 悬墨归心', scrollSeal: '明', areaBanner: '悬 墨 归 心' },
    expose_scroll: { scrollTitle: '昭雪结局 · 碎印开仓', scrollSeal: '雪', areaBanner: '昭 雪 天 下' },
    lone_blade: { scrollTitle: '孤剑结局 · 独断赤沙', scrollSeal: '孤', areaBanner: '独 断 赤 沙' },
    ink_fragment: { scrollTitle: '悬墨残章 · 赤沙余墨', scrollSeal: '墨', areaBanner: '玄 墨 残 章' },
  }[endingBranch];

  return {
    choice,
    endType,
    endingBranch,
    scrollTitle: scrollMeta.scrollTitle,
    scrollSeal: scrollMeta.scrollSeal,
    areaBanner: scrollMeta.areaBanner,
    outerEchoCount: outerEchoClauses.length,
    title: choice === 'expose' ? '终局 · 昭雪天下' : '终局 · 立斩玄墨',
    subTitle: choice === 'expose' ? '碎印开仓 · 破晓天光' : '孤刀断仇 · 破晓天光',
    timeIdAfterEnding: 'dawn',
    trueEndingUnlocked: choice === 'expose',
    eligibility: evalRes,
    epilogueLines: lines,
    epilogueText: lines.join('\n\n'),
  };
}
