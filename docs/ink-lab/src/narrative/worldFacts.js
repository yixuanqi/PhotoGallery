// Step 9: 世界事实引擎（World Facts Engine）
// 摒弃线性“打卡任务列表”，所有主副线推进、NPC 迁徙、招式演化与舆图落印均由客观发生的“世界事实”驱动。

export const BLADE_SCARS = {
  trial_heavy_cleave: {
    id: 'trial_heavy_cleave',
    regionId: '0,0',
    name: '崩山重劈',
    title: '断驿试锋石 · 崩山蓄势',
    effectShort: '解锁长按 J 键「蓄力崩山斩」：破敌架刀防势并可震塌演武坪残柱',
    lines: [
      '石门内侧那方半截黑碑被一道沉重纵劈斩裂，裂口深不见底——你沉肩提刀，失落已久的重斩劲力瞬间回涌双臂。',
      '【绝学初悟 · 崩山蓄力】：长按 J 键蓄满金鸣后松开，可斩出破防「崩山斩」；亦可诱敌撞碎演武坪石柱制造眩晕破绽！',
      '（自石缝中拾得 1 块「玄铁碎锋」，回篝火可重锻横刀升阶。）',
    ],
  },
  skill_shatter_guard: {
    id: 'skill_shatter_guard',
    regionId: '3,0',
    name: '震甲焚雷',
    title: '铁闸真意 · 震甲焚雷',
    effectShort: '抽飞黑火雷威能翻倍，重击一刀破玄铁盾，且酒葫芦上限永久 +1',
    lines: [
      '严拓卸下崩裂的铁甲残片，指向东关之外的血月凉州：“赈粮袋里装的全是赤沙……真正该挨这一刀的人，在凉州总坛。”',
      '【身法已悟 · 震甲焚雷】：重劈/崩山可一击震碎玄铁塔盾，酒葫芦上限永久升至 4 壶，架刀减伤稳度大增。',
    ],
  },
  skill_gale_blade: {
    id: 'skill_gale_blade',
    regionId: '1,-2',
    name: '驭风断刃',
    title: '剑冢真意 · 驭风断刃',
    effectShort: '绝壁阵风抗性大幅提升，且重劈/崩山斩挥出贯穿前方的苍白霜风剑气',
    lines: [
      '沈孤鸿将半截断剑插回霜雪之中：“你这路刀势里藏着沉沙谷的旧风。逆风不退，方见真锋。”',
      '【身法已悟 · 驭风断刃】：身法稳抗朔风推力，且蓄力崩山斩挥落时额外斩出一道远程霜风剑气。',
    ],
  },
  skill_shadow_sense: {
    id: 'skill_shadow_sense',
    regionId: '1,2',
    name: '听风潜影',
    title: '暗渠真意 · 听风潜影',
    effectShort: '暗区视野拓宽，实时感知敌兵视野弧与暗影水波，暗袭附带隐雾',
    lines: [
      '赤苇娘子掷下一枚无灯竹哨：“暗渠无灯，活下来的人不靠眼，靠风声与水纹。”',
      '【身法已悟 · 听风潜影】：在暗渠与夜色中感知范围大增，隐约洞见敌兵视野扇区与潜影足迹。',
    ],
  },
  scar_echo_iaido: {
    id: 'scar_echo_iaido',
    regionId: '0,-1',
    name: '滞墨双闪',
    title: '残锋 · 滞墨双闪',
    effectShort: '居合一闪落地后，原刀痕延时引爆二段朱砂余斩',
    lines: [
      '碑侧三寸刀沟如墨沉入青石，刀意滞而不散——正是当年北荒雪崖上同门切磋所留的「滞墨」劲路。',
      '【残锋已悟 · 滞墨双闪】：K 键居合一闪穿身落笔后，原路径将延时引爆二段朱砂余斩，破势倍增。',
    ],
  },
  scar_double_blink: {
    id: 'scar_double_blink',
    regionId: '0,1',
    name: '踏墨二段掠',
    title: '残锋 · 踏墨二段掠',
    effectShort: '轻功瞬移后 0.45s 内可再按 Space 二次折向掠影',
    lines: [
      '干涸河壁上两道斜掠足印与刀痕前后相接，借风折身、步不沾尘，分明是三年前护送流民突围的步法。',
      '【残锋已悟 · 踏墨二段掠】：Space 墨影瞬移落定瞬间，可再按 Space 触发二段折向瞬移，闪避与穿阵更加凌厉。',
    ],
  },
  scar_parry_ember: {
    id: 'scar_parry_ember',
    regionId: '-1,0',
    name: '燃锋弹反',
    title: '残锋 · 燃锋弹反',
    effectShort: '完美弹反窗拓宽，弹反成功刀锋附着燃锋金焰（下次攻击破防灼烧）',
    lines: [
      '风蚀赤岩上一记反震斜切，石面焦黑如火燎——“刀遇强锋莫硬折，借其势而燃己刃。”',
      '【残锋已悟 · 燃锋弹反】：完美弹反窗口微增，弹反成功后刀锋燃起灼金余焰，下一次挥刀必破格挡并灼烧敌身。',
    ],
  },
  ability_iaido: {
    id: 'ability_iaido',
    regionId: 'plateau',
    name: '赤沙拔刀斩',
    title: '裴骁传承 · 赤沙拔刀斩',
    effectShort: '长按 K 纳刀蓄势至鞘口金鸣闪星后松开，爆发超远穿身破防拔刀一闪',
    lines: [
      '赤沙断驿一战既毕，百户裴骁陌刀余韵化作三道赤金刀意贯入你的横刀刀鞘。',
      '【绝学传承 · 赤沙拔刀斩】：长按 K 键纳刀蓄势满 0.24 s（鞘口迸发炽金十字星闪与清鸣）后松开，可高速穿身横贯敌阵，必破格挡并贯穿沿途多敌！',
    ],
  },
  ability_shadow_blink: {
    id: 'ability_shadow_blink',
    regionId: 'south_river',
    name: '逐影瞬移',
    title: '琴魔传承 · 逐影瞬移',
    effectShort: '按 I / 右键化墨穿影瞬移，锁定或正前方有敌时直绕其背并赋予「逐影寒锋」破防增伤',
    lines: [
      '青绿竹海一战弦歇，素商肩头一缕青碧仙帛灵丝化入你的双袖与刀锋。',
      '【绝学传承 · 逐影瞬移】：按 I 键或鼠标右键可瞬间化影穿行 265 px，无视沿途敌身与暗器；锁定或面向敌人时直接绕至其后背，下一次斩击伤害 +45%、破势 +50% 并必破格挡！',
    ],
  },
  scar_iron_breaker: {
    id: 'scar_iron_breaker',
    regionId: '1,0',
    name: '裂锋破铁',
    title: '残锋 · 裂锋破铁',
    effectShort: '蓄力崩山提速 25%、震地波扩大，一击震塌风化残柱',
    lines: [
      '关隘断石一劈两半，切口平滑如镜。石底留有一句刻痕：“镇抚铁甲虽厚，蓄势沉肩可一刀贯之。”',
      '【残锋已悟 · 裂锋破铁】：J 键长按崩山蓄力显著提速、震地范围扩张，且可一击震塌风化残柱。',
    ],
  },
};

export const BLADE_SCAR_IDS = Object.keys(BLADE_SCARS);

/** 舆图自绘行迹印：仅展示玩家亲身触发过的真实经历，绝不提前画空槽催促打卡 */
export const WORLD_SEALS = [
  { fact: 'read_west_caravan', label: '西界残牍' },
  { fact: 'read_cave_west_mural', label: '西崖炭画' },
  { fact: 'read_north_stele',  label: '北碑旧案' },
  { fact: 'intel_north_ambush', label: '玄墨密捕' },
  { fact: 'read_river_letter', label: '苇谷暗道' },
  { fact: 'read_cave_well_names', label: '玄墨丙七' },
  { fact: 'read_east_order',   label: '东关封路' },
  { fact: 'obtained_liangzhou_pass', label: '凉州路引' },
  { fact: 'boss_spared',       label: '折印留锋' },
  { fact: 'laochen_pass_given', label: '故人东归' },
  { fact: 'read_canal_ledger',  label: '无灯密账' },
  { fact: 'intel_canal_valve',  label: '暗渠水图' },
  { fact: 'boss_chiwei_defeated', label: '赤苇息影' },
  { fact: 'boss_qinmo_defeated',  label: '竹海传影' },
  { fact: 'drained_canal_gate', label: '水闸暗通' },
  { fact: 'read_cliff_inscription', label: '剑冢旧铭' },
  { fact: 'read_cave_frost_healing', label: '霜崖药窟' },
  { fact: 'intel_cliff_oath',       label: '断碑旧誓' },
  { fact: 'boss_shen_defeated', label: '霜崖问剑' },
  { fact: 'dropped_cliff_zipline', label: '悬索东连' },
  { fact: 'found_red_sand_sacks',  label: '赤沙假粮' },
  { fact: 'found_real_granary_vault', label: '地窖真米' },
  { fact: 'boss_yantuo_defeated',  label: '铁闸既破' },
  { fact: 'boss_liuqinglan_defeated', label: '瘴消碧渊' },
  { fact: 'boss_chile_defeated', label: '长风归寂' },
  { fact: 'boss_thunder_defeated', label: '九霄雷息' },
  { fact: 'dropped_east_drawbridge', label: '吊桥归环' },
  { fact: 'read_liangzhou_gate_seal', label: '总坛门阙' },
  { fact: 'citadel_allies_rallied', label: '故人破阵' },
  { fact: 'boss_xiewujiu_defeated', label: '沉沙雪冤' },
  { fact: 'true_ending_unlocked',   label: '悬墨归心' },
];

export function createWorldFacts(initial = null) {
  const store = {};
  const listeners = new Set();

  if (initial && typeof initial === 'object') {
    for (const [k, v] of Object.entries(initial)) {
      if (typeof k === 'string' && (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string')) {
        store[k] = v;
      }
    }
  }

  function has(key) {
    return Boolean(store[key]);
  }

  function get(key, fallback = false) {
    return key in store ? store[key] : fallback;
  }

  function set(key, value = true) {
    if (typeof key !== 'string' || !key) return false;
    const prev = store[key];
    if (prev === value) return false;
    store[key] = value;
    for (const fn of listeners) {
      try { fn(key, value, prev); } catch { /* ignore listener errors */ }
    }
    return true;
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function hasTruthLead() {
    // 孤台本地闭环（悬赏榜 + 破山古庙值夜簿）或外域实质证据均可解锁裴骁留命
    return (has('read_bounty') && has('read_temple_watchlog'))
      || has('read_north_stele') || has('read_east_order') || has('intel_north_ambush')
      || has('found_red_sand_sacks') || has('found_real_granary_vault')
      || has('read_cave_west_mural') || has('read_cave_well_names');
  }

  function getLearnedScars() {
    return BLADE_SCAR_IDS.filter((id) => has(id));
  }

  function getEarnedSeals() {
    return WORLD_SEALS.filter((s) => has(s.fact));
  }

  function serialize() {
    const out = {};
    for (const [k, v] of Object.entries(store)) {
      if (v === true || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 64)) {
        out[k] = v;
      }
    }
    return out;
  }

  function hydrate(raw) {
    for (const k of Object.keys(store)) delete store[k];
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        if (typeof k === 'string' && k.length <= 48 && (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string')) {
          store[k] = v;
        }
      }
    }
  }

  return {
    has,
    get,
    set,
    onChange,
    hasTruthLead,
    getLearnedScars,
    getEarnedSeals,
    serialize,
    hydrate,
  };
}

/** 副线《断驿故人行》：根据当前世界事实动态决定故人是否已迁徙至对应区域 */
export function isTravelerPresent(npcId, facts) {
  if (!facts) return false;
  if (!facts.has('boss_defeated')) return false;
  if (npcId === 'traveler_aqi') return facts.has('guard_raider_alive') && !facts.has('afterlight_host_raider');
  if (npcId === 'traveler_laochen') return facts.has('guard_spearman_alive') && !facts.has('laochen_departed');
  if (npcId === 'traveler_xiaolin') return facts.has('guard_archer_alive') && !facts.has('afterlight_host_archer');
  return false;
}

/** 副线《断驿故人行》：故人偶遇动态对白与世界事实响应 */
export function resolveTravelerDialogue(npcId, facts, hero) {
  if (npcId === 'traveler_aqi') {
    const first = !facts.has('met_aqi_in_west');
    facts.set('met_aqi_in_west', true);
    if (first) {
      return {
        title: '西风沙口 · 解甲哨刀手阿七',
        lines: [
          '“哟，斗笠哥！没死在赤沙驿，倒在这沙口碰上了。”',
          '“裴百户既已卸印，我也懒得再替官府挨饿。西边风蚀岩壁上藏着一道古怪的焦黑刀痕，我瞧了半天看不懂，兴许合你这路刀法。”',
          '（阿七随手扔来半壶烈酒，继续低头打磨他的缺口刀。）',
        ],
        rewardGourd: hero && (hero.gourds || 0) < 3,
      };
    }
    return {
      title: '西风沙口 · 解甲哨刀手阿七',
      lines: [
        '“往西再走就是无主荒漠了，我等攒够干粮便南下找活路。西崖岩壁那道焦黑残锋，阁下不妨去参悟一番。”',
      ],
      rewardGourd: false,
    };
  }

  if (npcId === 'traveler_laochen') {
    facts.set('met_laochen_in_river', true);
    if (facts.has('laochen_pass_given')) {
      return {
        title: '干涸古河床 · 归乡枪卒老陈',
        lines: [
          '“有了这匣凉州路引，今晚就能借河谷绕过东关，回家见闺女了。”',
          '“阁下若真要往凉州深处查沉沙旧案，千万留神镇抚司玄墨卫——他们用的身法，和阁下倒有几分相像……”',
        ],
        rewardGourd: false,
      };
    }
    if (facts.has('obtained_liangzhou_pass')) {
      facts.set('laochen_pass_given', true);
      return {
        title: '干涸古河床 · 归乡枪卒老陈',
        lines: [
          '“这……这是镇抚司扣了半年的凉州路引？！阁下竟真从东关替我们抢回来了！”',
          '“大恩不言谢！这块祖传寒铁磨石留给你养刀——日后若攻凉州，老陈拼了这条命也会在城外替你压住箭雨！”',
          '【故人托付 · 寒铁养锋】：角色破势打击与招架稳度永久提升。',
        ],
        rewardWhetstone: true,
      };
    }
    return {
      title: '干涸古河床 · 归乡枪卒老陈',
      lines: [
        '“赤沙驿散了，我本想借这干河床偷渡回凉州见闺女……可东关封得死紧，没有路引根本过不去。”',
        '“听说东关古烽道那边还扣着一批旧路引匣。若是无缘拿到，老朽也只好另寻山路了。”',
      ],
      rewardGourd: false,
    };
  }

  if (npcId === 'traveler_xiaolin') {
    const first = !facts.has('met_xiaolin_in_north');
    facts.set('met_xiaolin_in_north', true);
    if (first) {
      return {
        title: '北荒残碑林 · 解甲弓手小林',
        lines: [
          '“我来替三年前冻毙在北碑外的流民点一炷香……多谢阁下当日在断驿手下留情。”',
          '“其实景元九年冬夜开偏门放粮的不只裴百户一人——当时还有位戴黑斗笠、使长横刀的玄墨死士反戈护民，后来坠入沉沙谷生死不明。阁下的刀势……真像极了他。”',
        ],
        rewardGourd: false,
      };
    }
    return {
      title: '北荒残碑林 · 解甲弓手小林',
      lines: [
        '“西北角那块裂开的古碑上留着一记深三寸的刀痕，听老兵说是三年前那位黑衣刀客留下的。风止时能隐约听见刀鸣。”',
      ],
      rewardGourd: false,
    };
  }

  return null;
}
