// Phase C: 「舆图迷雾」与望烽碑开图系统（双层水墨迷雾：流域级云海 + 主角足迹实时擦雾）
// 纯逻辑、零 DOM 硬依赖（支持浏览器与 Node.js 测试）；严格遵循「全程非线性」与「零文字提示」铁律。

import { clamp } from '../core/math.js';
import {
  BASIN_BY_ID,
  BASIN_DEFS,
  resolveBasinAtPoint,
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';

export const FOG_GRID_W = 200;
export const FOG_GRID_H = 125;
const FOG_CELL_COUNT = FOG_GRID_W * FOG_GRID_H; // 25,000 格，约 280 px / 格（覆盖 56k×35k 3 倍大陆）

/** 6 座区域主望烽碑（全部锚定在高度场验证平地，点亮后永久散开对应流域云海） */
export const WATCH_BEACON_SPECS = Object.freeze([
  {
    id: 'beacon_plateau',
    name: '丹霞望崖烽',
    regionId: 'plateau',
    x: 10320,
    y: 9560,
    factKey: 'watch_beacon_plateau_lit',
    clearsBasins: ['plateau'],
  },
  {
    id: 'beacon_west_pass',
    name: '赤峡观风烽',
    regionId: 'west_pass',
    x: 4680,
    y: 9520,
    factKey: 'watch_beacon_west_pass_lit',
    clearsBasins: ['west_pass', 'nw_transition', 'sw_transition'],
  },
  {
    id: 'beacon_north_snow',
    name: '残碑观星烽',
    regionId: 'north_snow',
    x: 11940,
    y: 5880,
    factKey: 'watch_beacon_north_snow_lit',
    clearsBasins: ['north_snow', 'ne_transition'],
  },
  {
    id: 'beacon_south_river',
    name: '古河望渡烽',
    regionId: 'south_river',
    x: 11560,
    y: 13580,
    factKey: 'watch_beacon_south_river_lit',
    clearsBasins: ['south_river', 'se_transition'],
  },
  {
    id: 'beacon_east_road',
    name: '东关焦土烽',
    regionId: 'east_road',
    x: 20040,
    y: 9510,
    factKey: 'watch_beacon_east_road_lit',
    clearsBasins: ['east_road'],
  },
  {
    id: 'beacon_citadel',
    name: '凉州镇关烽',
    regionId: 'citadel',
    x: 25540,
    y: 9590,
    factKey: 'watch_beacon_citadel_lit',
    clearsBasins: ['citadel_stairs', 'citadel'],
  },
  // --- Phase D 新增 3 倍大陆 3 座外域望烽碑（9 座望烽 100% 覆盖全部 16 流域！） ---
  {
    id: 'beacon_rainforest',
    name: '苍翠观瀑烽',
    regionId: 'rainforest',
    x: 34200,
    y: 20200,
    factKey: 'watch_beacon_rainforest_lit',
    clearsBasins: ['rainforest', 'marsh_pass'],
  },
  {
    id: 'beacon_grassland',
    name: '牧野望风烽',
    regionId: 'grassland',
    x: 15800,
    y: 24600,
    factKey: 'watch_beacon_grassland_lit',
    clearsBasins: ['grassland'],
  },
  {
    id: 'beacon_thunder',
    name: '断雷引电烽',
    regionId: 'thunder_plateau',
    x: 41200,
    y: 9600,
    factKey: 'watch_beacon_thunder_lit',
    clearsBasins: ['thunder_gorge', 'thunder_plateau'],
  },
]);

export const WATCH_BEACON_BY_ID = Object.freeze(
  Object.fromEntries(WATCH_BEACON_SPECS.map((b) => [b.id, b]))
);
export const WATCH_BEACON_IDS = Object.freeze(WATCH_BEACON_SPECS.map((b) => b.id));
const VALID_BEACON_SET = new Set(WATCH_BEACON_IDS);

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBitsetBase64(grid) {
  const byteLen = Math.ceil(grid.length / 8);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] >= 96) {
      bytes[i >> 3] |= (1 << (i & 7));
    }
  }
  let out = '';
  for (let i = 0; i < byteLen; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < byteLen ? bytes[i + 1] : 0;
    const b2 = i + 2 < byteLen ? bytes[i + 2] : 0;
    const trip = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(trip >> 18) & 63];
    out += B64_CHARS[(trip >> 12) & 63];
    out += i + 1 < byteLen ? B64_CHARS[(trip >> 6) & 63] : '=';
    out += i + 2 < byteLen ? B64_CHARS[trip & 63] : '=';
  }
  return out;
}

function decodeBitsetBase64(str, outGrid) {
  outGrid.fill(0);
  if (typeof str !== 'string' || !str.length) return;
  const rev = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_CHARS.length; i++) rev[B64_CHARS.charCodeAt(i)] = i;
  const byteLen = Math.ceil(outGrid.length / 8);
  const bytes = new Uint8Array(byteLen);
  let bi = 0;
  for (let i = 0; i < str.length && bi < byteLen; i += 4) {
    const c0 = rev[str.charCodeAt(i) & 127];
    const c1 = i + 1 < str.length ? rev[str.charCodeAt(i + 1) & 127] : 0;
    const c2 = i + 2 < str.length && str[i + 2] !== '=' ? rev[str.charCodeAt(i + 2) & 127] : -1;
    const c3 = i + 3 < str.length && str[i + 3] !== '=' ? rev[str.charCodeAt(i + 3) & 127] : -1;
    if (c0 < 0 || c1 < 0) break;
    bytes[bi++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0 && bi < byteLen) bytes[bi++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (c3 >= 0 && bi < byteLen) bytes[bi++] = ((c2 & 3) << 6) | c3;
  }
  for (let i = 0; i < outGrid.length; i++) {
    if ((bytes[i >> 3] >> (i & 7)) & 1) outGrid[i] = 255;
  }
}

export function sanitizeMapFogData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const litBeacons = [];
  if (Array.isArray(raw.litBeacons)) {
    const seen = new Set();
    for (const id of raw.litBeacons) {
      if (typeof id === 'string' && VALID_BEACON_SET.has(id) && !seen.has(id)) {
        seen.add(id);
        litBeacons.push(id);
      }
    }
  }
  const bits = typeof raw.bits === 'string' && raw.bits.length <= 8192 ? raw.bits : '';
  return { litBeacons, bits };
}

export function createMapFogState(initial = null) {
  const grid = new Uint8Array(FOG_CELL_COUNT);
  const litBeacons = new Set();
  const revealedBasins = new Set();
  let version = 1;
  let lastTrailX = -99999;
  let lastTrailY = -99999;

  function stampBasinClear(basinId) {
    const b = BASIN_BY_ID[basinId];
    if (!b) return;
    const isOuterWatershed = b.code >= 12;
    if (!isOuterWatershed) {
      const gx1 = clamp(Math.floor((b.x1 / WORLD_W) * FOG_GRID_W) - 1, 0, FOG_GRID_W - 1);
      const gx2 = clamp(Math.ceil((b.x2 / WORLD_W) * FOG_GRID_W) + 1, 0, FOG_GRID_W - 1);
      const gy1 = clamp(Math.floor((b.y1 / WORLD_H) * FOG_GRID_H) - 1, 0, FOG_GRID_H - 1);
      const gy2 = clamp(Math.ceil((b.y2 / WORLD_H) * FOG_GRID_H) + 1, 0, FOG_GRID_H - 1);
      for (let gy = gy1; gy <= gy2; gy++) {
        const rowOff = gy * FOG_GRID_W;
        for (let gx = gx1; gx <= gx2; gx++) {
          grid[rowOff + gx] = 255;
        }
      }
      return;
    }
    // Phase E1-R1 外域按真实山川分水岭曲线散雾（告别规整方框边界！）
    const padCells = 6;
    const gx1 = clamp(Math.floor((b.x1 / WORLD_W) * FOG_GRID_W) - padCells, 0, FOG_GRID_W - 1);
    const gx2 = clamp(Math.ceil((b.x2 / WORLD_W) * FOG_GRID_W) + padCells, 0, FOG_GRID_W - 1);
    const gy1 = clamp(Math.floor((b.y1 / WORLD_H) * FOG_GRID_H) - padCells, 0, FOG_GRID_H - 1);
    const gy2 = clamp(Math.ceil((b.y2 / WORLD_H) * FOG_GRID_H) + padCells, 0, FOG_GRID_H - 1);
    for (let gy = gy1; gy <= gy2; gy++) {
      const wy = ((gy + 0.5) / FOG_GRID_H) * WORLD_H;
      const rowOff = gy * FOG_GRID_W;
      for (let gx = gx1; gx <= gx2; gx++) {
        const wx = ((gx + 0.5) / FOG_GRID_W) * WORLD_W;
        if (resolveBasinAtPoint(wx, wy).id === basinId) {
          grid[rowOff + gx] = 255;
          // 柔和 1 格外沿羽化，使云海沿山脊自然晕散
          if (gx > 0 && grid[rowOff + gx - 1] < 150) grid[rowOff + gx - 1] = 150;
          if (gx + 1 < FOG_GRID_W && grid[rowOff + gx + 1] < 150) grid[rowOff + gx + 1] = 150;
        }
      }
    }
  }

  function revealTrailAt(wx, wy, radiusWorld = 1680, { force = false } = {}) {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return false;
    if (!force && Math.hypot(wx - lastTrailX, wy - lastTrailY) < 95) return false;
    lastTrailX = wx;
    lastTrailY = wy;

    const cellW = WORLD_W / FOG_GRID_W;
    const cellH = WORLD_H / FOG_GRID_H;
    const cx = wx / cellW;
    const cy = wy / cellH;
    const rx = radiusWorld / cellW;
    const ry = radiusWorld / cellH;
    const gx1 = clamp(Math.floor(cx - rx - 1), 0, FOG_GRID_W - 1);
    const gx2 = clamp(Math.ceil(cx + rx + 1), 0, FOG_GRID_W - 1);
    const gy1 = clamp(Math.floor(cy - ry - 1), 0, FOG_GRID_H - 1);
    const gy2 = clamp(Math.ceil(cy + ry + 1), 0, FOG_GRID_H - 1);

    let changed = false;
    for (let gy = gy1; gy <= gy2; gy++) {
      const dy = (gy + 0.5 - cy) / ry;
      const dy2 = dy * dy;
      if (dy2 > 1.0) continue;
      const rowOff = gy * FOG_GRID_W;
      for (let gx = gx1; gx <= gx2; gx++) {
        const dx = (gx + 0.5 - cx) / rx;
        const d = Math.sqrt(dx * dx + dy2);
        if (d > 1.0) continue;
        // 柔性水墨笔刷羽化边缘：内圈 0..0.68 全开(255)，外沿 0.68..1.0 平滑衰减
        const val = d <= 0.68 ? 255 : Math.round(255 * (1 - (d - 0.68) / 0.32));
        if (val > grid[rowOff + gx]) {
          grid[rowOff + gx] = val;
          changed = true;
        }
      }
    }
    if (changed) version += 1;
    return changed;
  }

  function lightBeacon(beaconId) {
    const spec = WATCH_BEACON_BY_ID[beaconId];
    if (!spec) return { ok: false, isNew: false, clearedBasins: [] };
    const isNew = !litBeacons.has(beaconId);
    litBeacons.add(beaconId);
    for (const bid of spec.clearsBasins) {
      revealedBasins.add(bid);
      stampBasinClear(bid);
    }
    revealTrailAt(spec.x, spec.y, 1450, { force: true });
    version += 1;
    return { ok: true, isNew, spec, clearedBasins: spec.clearsBasins.slice() };
  }

  function isBeaconLit(beaconId) {
    return litBeacons.has(beaconId);
  }

  function isBasinRevealed(basinId) {
    return revealedBasins.has(basinId);
  }

  function isPointRevealed(wx, wy) {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return false;
    const basin = resolveBasinAtPoint(wx, wy);
    if (basin && revealedBasins.has(basin.id)) return true;
    const gx = clamp(Math.floor((wx / WORLD_W) * FOG_GRID_W), 0, FOG_GRID_W - 1);
    const gy = clamp(Math.floor((wy / WORLD_H) * FOG_GRID_H), 0, FOG_GRID_H - 1);
    return grid[gy * FOG_GRID_W + gx] >= 96;
  }

  function getExploredRatio() {
    let lit = 0;
    let active = 0;
    const gx1 = Math.floor((1400 / WORLD_W) * FOG_GRID_W);
    const gx2 = Math.ceil(((WORLD_W - 1400) / WORLD_W) * FOG_GRID_W);
    const gy1 = Math.floor((1400 / WORLD_H) * FOG_GRID_H);
    const gy2 = Math.ceil(((WORLD_H - 1400) / WORLD_H) * FOG_GRID_H);
    for (let gy = gy1; gy < gy2; gy++) {
      const rowOff = gy * FOG_GRID_W;
      for (let gx = gx1; gx < gx2; gx++) {
        active += 1;
        if (grid[rowOff + gx] >= 96) lit += 1;
      }
    }
    return active > 0 ? clamp(lit / active, 0, 1) : 0;
  }

  function reset({ startX = 9810, startY = 9675 } = {}) {
    grid.fill(0);
    litBeacons.clear();
    revealedBasins.clear();
    lastTrailX = -99999;
    lastTrailY = -99999;
    revealTrailAt(startX, startY, 1650, { force: true });
    version += 1;
  }

  function revealAll() {
    for (const id of WATCH_BEACON_IDS) lightBeacon(id);
    grid.fill(255);
    for (const b of BASIN_DEFS) revealedBasins.add(b.id);
    version += 1;
  }

  function hydrate(raw, { fallbackX = 9810, fallbackY = 9675, litCampfires = null, campfireDefs = null } = {}) {
    grid.fill(0);
    litBeacons.clear();
    revealedBasins.clear();
    lastTrailX = -99999;
    lastTrailY = -99999;
    const clean = sanitizeMapFogData(raw);
    if (clean) {
      if (clean.bits) decodeBitsetBase64(clean.bits, grid);
      for (const id of clean.litBeacons) {
        lightBeacon(id);
      }
    }
    // 兼容旧存档：自动擦开已点亮营火与当前落脚点局部范围
    if (litCampfires && campfireDefs) {
      for (const cid of litCampfires) {
        const c = campfireDefs[cid];
        if (c) revealTrailAt(c.x, c.y, 1250, { force: true });
      }
    }
    revealTrailAt(fallbackX, fallbackY, 1280, { force: true });
    version += 1;
  }

  function serialize() {
    return {
      litBeacons: WATCH_BEACON_IDS.filter((id) => litBeacons.has(id)),
      bits: encodeBitsetBase64(grid),
    };
  }

  if (initial) hydrate(initial);

  return {
    grid,
    litBeacons,
    revealedBasins,
    get version() { return version; },
    revealTrailAt,
    lightBeacon,
    isBeaconLit,
    isBasinRevealed,
    isPointRevealed,
    getExploredRatio,
    getLitBeaconIds: () => WATCH_BEACON_IDS.filter((id) => litBeacons.has(id)),
    getRevealedBasinIds: () => Array.from(revealedBasins),
    reset,
    revealAll,
    hydrate,
    serialize,
  };
}
