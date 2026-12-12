import { DEFAULT_SETUP, GARAGE_OPTIONS } from './garage-options.js';

// Exploration log only. The normal-load proxy times lateral travel is a comparison
// metric, not tangential work, tread loss, available grip or remaining service life.
const storageKey = 'rc-songxi-tire-use-v1';
const surfaces = { hardstand: '硬地', sand: '沙地', mud: '泥地', wet: '湿地', rock: '碎石', root: '树根', other: '其他' };
const positions = ['左前', '右前', '左后', '右后'];
const empty = () => ({ distanceM: 0, lateralM: 0, weightedLateralNm: 0 });
const valid = n => Number.isFinite(n) && n >= 0;

function readSets(storage) {
  let raw;
  try { raw = JSON.parse(storage?.getItem(storageKey) ?? 'null'); } catch { /* Optional storage. */ }
  return Object.fromEntries(Object.keys(GARAGE_OPTIONS.tires).map(tires => [tires, positions.map((_, i) => {
    const wheel = {};
    for (const id of Object.keys(surfaces)) {
      const row = raw?.[tires]?.[i]?.[id];
      if (!row || !valid(row.distanceM) || !valid(row.lateralM) ||
          !(row.weightedLateralNm === null || valid(row.weightedLateralNm))) continue;
      wheel[id] = { distanceM: row.distanceM, lateralM: row.lateralM, weightedLateralNm: row.weightedLateralNm };
    }
    return wheel;
  })]));
}

function reading(wheel) {
  const result = { ...empty(), bySurface: {} };
  for (const [surface, row] of Object.entries(wheel)) {
    result.bySurface[surface] = { ...row };
    result.distanceM += row.distanceM;
    result.lateralM += row.lateralM;
    result.weightedLateralNm = result.weightedLateralNm === null || row.weightedLateralNm === null
      ? null : result.weightedLateralNm + row.weightedLateralNm;
  }
  return result;
}

export function createTireUse({ storage, root } = {}) {
  const sets = readSets(storage);
  const display = root && createDisplay(root);
  let active = DEFAULT_SETUP.tires;
  let driving = false;
  let dirty = false;
  let sinceSave = 0;

  function snapshot(tires = active) {
    if (!Object.hasOwn(sets, tires)) return null;
    return { tires, wheels: sets[tires].map(reading) };
  }
  function save() {
    if (!dirty) return;
    sinceSave = 0;
    try {
      storage?.setItem(storageKey, JSON.stringify(sets));
      dirty = false;
    } catch { /* Retain the in-memory log if writes are blocked. */ }
  }
  function setDriving(enabled, tires) {
    const next = Object.hasOwn(sets, tires) ? tires : DEFAULT_SETUP.tires;
    const record = Boolean(enabled) && next === tires;
    if (active === next && driving === record) return;
    save();
    active = next;
    driving = record;
    if (!driving) display?.(snapshot());
  }
  function sample(index, contact, dt) {
    if (!driving || !Number.isInteger(index) || index < 0 || index >= positions.length || !Number.isFinite(dt) || dt <= 0) return;
    // One callback per wheel per fixed step. Count elapsed time once.
    if (index === 0 && dirty && (sinceSave += dt) >= 5) save();
    const { inContact, surfaceId, centreSpeedMps, lateralSlipMps, loadN, forceSource } = contact;
    // Ignore solver creep and frames without a valid pair of contact positions.
    if (!inContact || !valid(centreSpeedMps) || centreSpeedMps < .01 || !Number.isFinite(lateralSlipMps) ||
        (Number.isFinite(loadN) && loadN <= 0)) return;
    const id = Object.hasOwn(surfaces, surfaceId) ? surfaceId : 'other';
    const row = sets[active][index][id] ??= empty();
    const scrub = Math.abs(lateralSlipMps) * dt;
    row.distanceM += centreSpeedMps * dt;
    row.lateralM += scrub;
    if (scrub > 0 && row.weightedLateralNm !== null) {
      row.weightedLateralNm = valid(loadN) && forceSource === 'springLimitedEstimateN'
        ? row.weightedLateralNm + loadN * scrub : null;
    }
    dirty = true;
  }
  display?.(snapshot());
  return { sample, setDriving, save, snapshot };
}

function createDisplay(root) {
  root.innerHTML = `<details>
    <summary>轮胎磨耗参考</summary>
    <table aria-label="探索时各轮接地和横向擦移">
      <thead><tr><th>轮位</th><th>接地 m</th><th>横擦 cm</th><th>加权 N·m</th></tr></thead>
      <tbody>${positions.map(name => `<tr><th scope="row">${name}</th><td></td><td></td><td></td></tr>`).join('')}</tbody>
    </table>
    <p class="tire-surfaces"></p>
    <p>仅统计探索。按估算轮载加权横擦距离，不推算寿命，不改变抓地。</p>
  </details>`;
  const cells = root.querySelectorAll('td');
  const distribution = root.querySelector('.tire-surfaces');
  const format = n => n === null ? '—' : n > 0 && n < .01 ? '<0.01' : n.toFixed(2);
  return ({ wheels }) => {
    const bySurface = {};
    wheels.forEach((wheel, index) => {
      cells[index * 3].textContent = format(wheel.distanceM);
      cells[index * 3 + 1].textContent = format(wheel.lateralM * 100);
      cells[index * 3 + 2].textContent = format(wheel.weightedLateralNm);
      for (const [id, row] of Object.entries(wheel.bySurface)) {
        bySurface[id] = (bySurface[id] ?? 0) + row.distanceM / wheels.length;
      }
    });
    const parts = Object.entries(bySurface).sort((a,b) => b[1] - a[1]).map(([id,m]) => surfaces[id] + ' ' + format(m) + ' m');
    distribution.textContent = parts.length ? '四轮平均接地里程 · ' + parts.join(' · ') : '这套轮胎尚无探索记录';
  };
}
