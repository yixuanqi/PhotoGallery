// All three crossings have a straight, level approach. The two lanes share
// the deck only after it has physically reached the height of the banks.
export const plate = -7.1;
export const contact = 2.52 + 1.1; // front cleats and half the crate
export const mooring = (l) => l.edge - 3;
export const home = (l, i) => l.edge + 3.55 - i * 1.14;
// The near side of the raft's flag post is at Z = -3.55. Allow for the
// 1.4-unit half-width of the tracks and the last fraction of a turn.
export const ferryLane = -2.12;
const inLane = (z) => z >= ferryLane;
export const onFerryBank = (g) => g.level.dock && g.player.x <= -g.level.edge - 2.52;
export const canBoard = (g, z, yaw) =>
  g.puzzle.phase === 'drive' && inLane(z) && Math.abs(yaw) <= 0.14;
const inReach = (g) => g.onBridge && g.player.x >= -g.level.edge - 4.3 &&
  (!g.level.dock || inLane(g.player.z));

export function createPuzzle(l) {
  switch (l.puzzle) {
    case 'forest':
      return { box: -12.7, friend: -1, pressed: false, press: 0, open: 0 };
    case 'canal':
      return { level: -1.45, target: -1.45, locked: false };
    case 'ferry':
      return { phase: 'wait', raft: -mooring(l), delivered: 0 };
    default:
      return null;
  }
}

export function restorePuzzle(g, checkpoint) {
  const { level: l, puzzle: q } = g;
  g.checkpoint = checkpoint;
  if (l.puzzle === 'forest') Object.assign(q, { box: plate, pressed: true, press: 1, open: 1 });
  if (l.puzzle === 'canal') Object.assign(q, { level: 0, target: 0, locked: true });
  if (l.puzzle === 'ferry') {
    q.delivered = checkpoint === 1 ? 2 : 3;
    q.phase = checkpoint === 1 ? 'wait' : 'drive';
    for (let i = 0; i < q.delivered; i++)
      Object.assign(g.ducks[i], { stage: 5, x: home(l, i), waiting: true, yaw: -Math.PI });
  }
}

export function limits(g) {
  const { level: l, puzzle: q } = g;
  if (l.puzzle === 'forest' && !g.checkpoint) return [l.origin - 5, plate - contact];
  if (l.puzzle === 'ferry') {
    if (q.phase === 'landed') return [mooring(l), l.end];
    if (q.phase === 'drive') return [l.origin - 5, -mooring(l)];
  } else if (g.checkpoint) return [l.origin - 5, l.end];
  return [l.origin - 5, -l.edge - 2.52];
}

export function callCrossing(g) {
  const { level: l, puzzle: q } = g;
  if (!g.onBridge) return;
  if (l.puzzle === 'forest' && !q.pressed && q.box === plate) {
    q.pressed = true;
    g.sound('wood');
  }
  if (!inReach(g)) return;
  if (l.puzzle === 'canal' && !q.locked && Math.abs(q.level) <= 0.2) {
    q.locked = true;
    q.target = 0;
    g.sound('wood');
  }
  if (l.puzzle === 'ferry' && q.phase === 'wait') q.phase = 'boarding';
}

export function bubbleCrossing(g) {
  const { level: l, puzzle: q } = g;
  if (!inReach(g)) return;
  if (l.puzzle === 'canal' && !q.locked) q.target = Math.min(0.4, q.target + 0.8);
  if (l.puzzle === 'ferry' && q.phase === 'ready') {
    q.phase = 'out';
    g.sound('wood');
  }
}

export function riverCue(g, touch) {
  const { level: l, puzzle: q } = g;
  const call = touch ? '吹哨' : '按空格';
  const puff = touch ? '点泡泡' : '按 F';
  if (g.player.x > l.edge + 2.52) return '等小鸭们跟上来';
  if (l.puzzle !== 'ferry' && g.checkpoint) return '桥接好啦，一起开到对岸 →';
  if (l.puzzle === 'forest') {
    if (q.pressed) return '松鼠在放桥啦';
    return q.box < plate ? '往前推，把木箱推到橡果上 →' : call + '，请松鼠放桥';
  }
  if (l.puzzle === 'canal') {
    if (!inReach(g)) return '开到水闸边 →';
    if (q.locked) return '水闸锁好啦';
    if (Math.abs(q.level) <= 0.2) return '到绿线啦！' + call + '锁住水闸';
    if (q.level > 0.2) return '水太高啦，等它回到绿线';
    if (q.target > q.level) return '水位上升中…';
    return puff + (q.target < -1 ? '，用泡泡升水位' : '，再来一个泡泡');
  }
  if (onFerryBank(g) && !inLane(g.player.z) && ['wait', 'ready', 'drive'].includes(q.phase))
    return '往画面下方开，回到木筏前 ↓';
  if (q.phase === 'drive' && onFerryBank(g) && !canBoard(g, g.player.z, g.player.yaw))
    return '对准木筏上的白箭头 →';
  switch (q.phase) {
    case 'wait':
      if (!inReach(g)) return '开到渡口 →';
      return call + (q.delivered ? '，让最后一只上筏' : '，让两只小鸭先上筏');
    case 'boarding': return '等小鸭坐稳…';
    case 'ready': return inReach(g) ? puff + '，用泡泡送它们过河' : '开回渡口送小鸭 →';
    case 'out': return '小鸭出发啦！';
    case 'unloading': return '靠岸啦，小心脚下';
    case 'back': return '已到岸 ' + q.delivered + ' / 3，等木筏回来';
    case 'drive': return '轮到豆豆号了，开上木筏 →';
    case 'sailing': return '小鸭在对岸等你';
    case 'landed': return '开上岸，和小鸭会合 →';
  }
}
