// 阶段 C：手绘矢量水墨角色半身肖像库（零外置图集、纯宣纸墨韵 + 朱砂印款）
// 覆盖：断臂伤卒老马、镇抚司百户裴骁、暗渠影主赤苇娘子、断碑剑师沈孤鸿、铁闸镇将严拓、玄墨大都督谢无咎、主角玄墨丙七、江湖行客

function wrapInkPortrait(innerSvg, sealChar, bgTop = '#2a2219', bgBot = '#17120e', accent = '#d8a24a') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 88" width="72" height="80" aria-hidden="true">
    <defs>
      <linearGradient id="pbg_${sealChar}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBot}"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="78" height="86" rx="5" fill="url(#pbg_${sealChar})" stroke="${accent}" stroke-opacity="0.62" stroke-width="1.4"/>
    <rect x="4" y="4" width="72" height="80" rx="3" fill="none" stroke="#f2e2c0" stroke-opacity="0.14" stroke-width="0.8"/>
    ${innerSvg}
    <rect x="59" y="7" width="14" height="16" rx="2" fill="#9c241a" stroke="#f0c878" stroke-width="0.7"/>
    <text x="66" y="18.5" text-anchor="middle" fill="#faebd0" font-size="10.5" font-weight="700" font-family="Songti SC, STSong, serif">${sealChar}</text>
  </svg>`;
}

const INK_PORTRAIT_BUILDERS = {
  // 断臂伤卒老马：旧布抹额、灰白须眉、右袖空垂、暖茶烟气
  laoma: () => wrapInkPortrait(`
    <circle cx="38" cy="36" r="24" fill="#d8a24a" fill-opacity="0.12"/>
    <path d="M12 84 Q18 58 38 56 Q58 58 64 84 Z" fill="#2c241d" stroke="#8a7459" stroke-width="1.4"/>
    <path d="M51 64 Q58 70 55 83" fill="none" stroke="#18120e" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="38" cy="37" rx="12.5" ry="14" fill="#d9c09b" stroke="#221913" stroke-width="1.5"/>
    <path d="M24 31 Q38 24 52 31 L50 25 Q38 19 26 25 Z" fill="#5e4b38" stroke="#cbb084" stroke-width="0.9"/>
    <path d="M31 37 Q34 35.5 36 37 M41 37 Q44 35.5 46 37" stroke="#201812" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M32 45 Q38 49 44 45 M34 48 Q38 53 42 48" stroke="#a89882" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M18 68 Q22 61 19 54 M23 64 Q27 58 24 52" stroke="#e8d8b8" stroke-opacity="0.55" stroke-width="1.3" fill="none" stroke-linecap="round"/>
  `, '茶', '#31261b', '#18120d', '#d8a24a'),

  // 镇抚司百户裴骁：铁盔朱缨、断眉刀疤、厚肩甲与背后陌刀柄
  peixiao: () => wrapInkPortrait(`
    <line x1="16" y1="78" x2="62" y2="14" stroke="#d8c8a8" stroke-width="2.6" stroke-opacity="0.65"/>
    <path d="M10 84 Q16 54 39 52 Q62 54 68 84 Z" fill="#2a221e" stroke="#b88446" stroke-width="1.6"/>
    <path d="M16 62 L29 55 L39 64 L49 55 L62 62" fill="none" stroke="#d8a24a" stroke-width="1.8"/>
    <ellipse cx="39" cy="36" rx="12" ry="13.5" fill="#d8be98" stroke="#1e1612" stroke-width="1.6"/>
    <path d="M24 30 Q39 14 54 30 L51 22 Q39 10 27 22 Z" fill="#2c2827" stroke="#c89e5a" stroke-width="1.2"/>
    <path d="M39 14 Q47 8 53 16" stroke="#c83226" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M31 36 L36 37.5 M42 37.5 L47 36" stroke="#1a120e" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="43" y1="31" x2="47" y2="41" stroke="#a62b22" stroke-width="1.4"/>
    <path d="M33 45 Q39 48 45 45" stroke="#241a14" stroke-width="2" fill="none"/>
  `, '骁', '#332219', '#160f0c', '#d47c48'),

  // 暗渠影主赤苇娘子：竹影、朱红面纱与双钗剪影
  chiwei: () => wrapInkPortrait(`
    <line x1="14" y1="82" x2="22" y2="12" stroke="#11191a" stroke-width="3.2" stroke-opacity="0.65"/>
    <line x1="20" y1="34" x2="10" y2="26" stroke="#2c4442" stroke-width="1.8"/>
    <path d="M14 84 Q20 58 40 56 Q60 58 66 84 Z" fill="#1e2224" stroke="#b8382c" stroke-width="1.5"/>
    <path d="M24 38 Q22 18 40 16 Q58 18 56 38 L52 54 L28 54 Z" fill="#161416"/>
    <ellipse cx="40" cy="36" rx="11" ry="13" fill="#e2ceb0" stroke="#1a1514" stroke-width="1.4"/>
    <path d="M29 40 Q40 43 51 40 L49 52 Q40 56 31 52 Z" fill="#a8241d" stroke="#e2a868" stroke-width="0.9"/>
    <path d="M32 35 Q35.5 33.5 38 35.5 M42 35.5 Q44.5 33.5 48 35" stroke="#141010" stroke-width="1.7" fill="none"/>
    <line x1="26" y1="22" x2="54" y2="17" stroke="#e0b668" stroke-width="1.5"/>
  `, '苇', '#1a2729', '#101416', '#c84a3c'),

  // 断碑剑师沈孤鸿：风雪斗笠、霜白散鬓、苍青披肩与残剑柄
  shen: () => wrapInkPortrait(`
    <circle cx="40" cy="34" r="24" fill="#9bd8f2" fill-opacity="0.14"/>
    <line x1="58" y1="78" x2="24" y2="18" stroke="#c8e6f5" stroke-width="2.4" stroke-opacity="0.58"/>
    <path d="M12 84 Q18 56 40 54 Q62 56 68 84 Z" fill="#23303b" stroke="#9ec4dc" stroke-width="1.5"/>
    <path d="M28 52 Q40 62 52 52" fill="none" stroke="#dbeefa" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="40" cy="39" rx="11" ry="12.5" fill="#d8ceb8" stroke="#1d242a" stroke-width="1.4"/>
    <path d="M12 31 Q40 12 68 31 Q40 36 12 31 Z" fill="#2c3944" stroke="#d8f0ff" stroke-width="1.4"/>
    <path d="M26 36 Q24 46 28 53 M54 36 Q56 46 52 53" stroke="#e4eef4" stroke-width="1.6" fill="none"/>
    <path d="M33 40 L37 40.5 M43 40.5 L47 40" stroke="#1a2228" stroke-width="1.6"/>
  `, '孤', '#1c2a36', '#10171e', '#8ec8e8'),

  // 铁闸镇将严拓：玄铁兜鍪、重甲铁盾与焦土火星
  yantuo: () => wrapInkPortrait(`
    <circle cx="24" cy="24" r="20" fill="#e86826" fill-opacity="0.16"/>
    <path d="M8 84 Q14 50 40 48 Q66 50 72 84 Z" fill="#232020" stroke="#8a7a6a" stroke-width="2"/>
    <path d="M14 58 L28 54 L28 84 L12 84 Z" fill="#322d2b" stroke="#c89a54" stroke-width="1.4"/>
    <ellipse cx="42" cy="36" rx="12" ry="13.5" fill="#cdb08c" stroke="#1a1512" stroke-width="1.6"/>
    <path d="M26 32 Q42 12 58 32 L56 42 L51 34 L33 34 L28 42 Z" fill="#282626" stroke="#c89c52" stroke-width="1.3"/>
    <path d="M35 37 L40 38.5 M45 38.5 L50 37" stroke="#161210" stroke-width="2"/>
    <path d="M36 45 L48 45" stroke="#241b16" stroke-width="2.2"/>
  `, '闸', '#2d1f18', '#15100e', '#d9783a'),

  // 玄墨大都督谢无咎：血月光轮、乌纱展翅官帽、森冷玄袍
  xiewujiu: () => wrapInkPortrait(`
    <circle cx="40" cy="34" r="22" fill="#a81d24" fill-opacity="0.52" stroke="#f05a4e" stroke-opacity="0.45" stroke-width="1.2"/>
    <path d="M10 84 Q16 54 40 52 Q64 54 70 84 Z" fill="#181216" stroke="#c83834" stroke-width="1.6"/>
    <path d="M30 56 L40 72 L50 56" fill="none" stroke="#e2b45e" stroke-width="1.6"/>
    <ellipse cx="40" cy="37" rx="11" ry="13" fill="#dfd2be" stroke="#140e12" stroke-width="1.5"/>
    <path d="M26 26 L54 26 L50 15 L30 15 Z" fill="#171216" stroke="#d8a24a" stroke-width="1.1"/>
    <line x1="12" y1="22" x2="68" y2="22" stroke="#171216" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M32 36 L37 37.5 M43 37.5 L48 36" stroke="#8a181c" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M36 45 Q40 43.5 44 45" stroke="#1e1518" stroke-width="1.6" fill="none"/>
  `, '墨', '#2a1216', '#120a0d', '#dc4a42'),

  // 主角无名刀客 / 玄墨丙七：黑斗笠压眉、赤砂围巾、长横刀柄
  hero: () => wrapInkPortrait(`
    <line x1="20" y1="78" x2="58" y2="18" stroke="#e8dcc2" stroke-width="2.4" stroke-opacity="0.72"/>
    <path d="M12 84 Q18 56 40 54 Q62 56 68 84 Z" fill="#1d1917" stroke="#8a7459" stroke-width="1.4"/>
    <path d="M24 54 Q40 62 58 53 Q64 60 68 68" fill="none" stroke="#b82c22" stroke-width="4.5" stroke-linecap="round"/>
    <ellipse cx="40" cy="40" rx="10.5" ry="12" fill="#d8c09c" stroke="#1a1512" stroke-width="1.4"/>
    <path d="M10 33 Q40 13 70 33 Q40 38 10 33 Z" fill="#1d1815" stroke="#c89e5a" stroke-width="1.4"/>
    <path d="M33 41 L37 41 M43 41 L47 41" stroke="#18120e" stroke-width="1.7"/>
  `, '刃', '#282018', '#14100d', '#d8a24a'),

  // 江湖行客 / 破山神庙避风客
  guest: () => wrapInkPortrait(`
    <circle cx="40" cy="38" r="22" fill="#e6b868" fill-opacity="0.12"/>
    <path d="M14 84 Q20 56 40 54 Q60 56 66 84 Z" fill="#2d261f" stroke="#988060" stroke-width="1.4"/>
    <ellipse cx="40" cy="37" rx="11" ry="13" fill="#d6be98" stroke="#1f1812" stroke-width="1.4"/>
    <path d="M22 33 Q40 16 58 33 Q40 36 22 33 Z" fill="#4f3e2c" stroke="#bda276" stroke-width="1.1"/>
    <path d="M33 38 Q35.5 36.5 38 38 M42 38 Q44.5 36.5 47 38" stroke="#1e1712" stroke-width="1.5" fill="none"/>
    <path d="M35 45 Q40 47.5 45 45" stroke="#524030" stroke-width="1.6" fill="none"/>
  `, '客', '#2b2219', '#15100c', '#c8a060'),
};

export function getInkPortraitSvg(portraitId) {
  if (!portraitId) return '';
  const fn = INK_PORTRAIT_BUILDERS[portraitId];
  return fn ? fn() : '';
}

/** 按标题或角色类型自动匹配对应水墨半身肖像 */
export function inferPortraitId(title = '', kind = '', ref = null) {
  const t = String(title || '');
  if (ref && ref.archetype) {
    if (ref.archetype === 'general') return 'peixiao';
    if (ref.archetype === 'chiwei') return 'chiwei';
    if (ref.archetype === 'shen') return 'shen';
    if (ref.archetype === 'yantuo') return 'yantuo';
    if (ref.archetype === 'xiewujiu') return 'xiewujiu';
  }
  if (t.includes('老马') || t.includes('废茶棚')) return 'laoma';
  if (t.includes('裴骁') || t.includes('裴百户')) return 'peixiao';
  if (t.includes('赤苇')) return 'chiwei';
  if (t.includes('沈孤鸿') || t.includes('霜崖冰窟')) return 'shen';
  if (t.includes('严拓') || t.includes('铁闸真意')) return 'yantuo';
  if (t.includes('谢无咎') || t.includes('玄墨大都督')) return 'xiewujiu';
  if (t.includes('阿七') || t.includes('老陈') || t.includes('小林') || t.includes('破山神庙')) return 'guest';
  if (kind === 'opening' || kind === 'sword_soul' || t.includes('丙七') || t.includes('终局')) return 'hero';
  return null;
}
