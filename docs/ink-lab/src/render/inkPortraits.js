// 同一张 4×2 画册供交谈和行记共用，留出一像素的内沿以免相邻画面串色。
const PORTRAITS = new Map([
  ['laoma', '茶'], ['peixiao', '骁'], ['chiwei', '苇'], ['shen', '孤'],
  ['yantuo', '闸'], ['xiewujiu', '墨'], ['hero', '刃'], ['guest', '客'],
]);
const PORTRAIT_ART = './src/render/art/portraits.webp';

export function getInkPortraitSvg(portraitId) {
  const seal = PORTRAITS.get(portraitId);
  if (!seal) return '';
  const cell = Array.from(PORTRAITS.keys()).indexOf(portraitId);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88" viewBox="0 0 100 100" overflow="hidden" aria-hidden="true">
    <rect width="100" height="100" fill="#483528"/>
    <image href="${PORTRAIT_ART}" x="${-1 - (cell % 4) * 102}" y="${-1 - Math.floor(cell / 4) * 102}" width="408" height="204"/>
    <rect x="1" y="1" width="98" height="98" fill="none" stroke="#e2bd80" stroke-opacity=".6"/>
    <g transform="translate(79 76) rotate(-4)">
      <rect width="16" height="19" rx="1" fill="#912a1d" stroke="#eab980" stroke-width=".7"/>
      <text x="8" y="14" text-anchor="middle" fill="#ffebca" font-family="STSong, SimSun, serif" font-size="12">${seal}</text>
    </g>
  </svg>`;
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
