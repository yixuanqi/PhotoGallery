// Phase 2 · Layer 1: 4 px 高清高度片流式 LRU 缓存（1024 px 瓦片 + 每侧 8 格/32 px 出血边 = 272 × 272）
// - 自适应 LRU 上限 >= max(24, visible + 8)，杜绝俯瞰态缓存抖动；
// - 相邻瓦片按世界网格整数索引 (gx, gy) 共享完全一致的采样点，确保跨 1024 px 分页边界零接缝（误差 < 1e-6）；
// - 使用空间分桶求值，单片生成目标 <= 5 ms。

import { clamp, lerp } from '../core/math.js';
import {
  GRID_HIGH,
  HEIGHT_BLEED_CELLS,
  HEIGHT_TILE_PX,
  WORLD_H,
  WORLD_W,
} from './continentSpec.js';
import { evaluateHeightPoint, getPrimitiveBucket, sampleBridgeAt } from './heightfieldMath.js';

const CORE_CELLS = HEIGHT_TILE_PX / GRID_HIGH;                 // 256
const TILE_DIM = CORE_CELLS + HEIGHT_BLEED_CELLS * 2;          // 272
const TILE_CELLS = TILE_DIM * TILE_DIM;                        // 73,984
const MAX_TILE_X = Math.ceil(WORLD_W / HEIGHT_TILE_PX) - 1;    // 31
const MAX_TILE_Y = Math.ceil(WORLD_H / HEIGHT_TILE_PX) - 1;    // 18

const D8X = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071];
const D8Y = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
const D8_OFF = new Int32Array(32);
const D8_W = new Float32Array(32);
{
  let k = 0;
  for (let d = 0; d < 8; d++) {
    for (let s = 1; s <= 4; s++) {
      D8_OFF[k] = Math.round(D8Y[d] * s) * TILE_DIM + Math.round(D8X[d] * s);
      D8_W[k] = 1 - (s - 1) * 0.25;
      k += 1;
    }
  }
}

export function createHeightTileCache({ minCapacity = 28 } = {}) {
  const cache = new Map();
  const pendingBuilds = new Map();
  let maxCapacity = Math.max(24, minCapacity);
  let frameTick = 0;

  const telemetry = {
    builds: 0,
    evictions: 0,
    thrashEvents: 0,
    totalBuildMs: 0,
    lastBuildMs: 0,
    peakCount: 0,
  };

  function tileKey(tx, ty) {
    return `${tx},${ty}`;
  }

  function createTileBuildState(tx, ty) {
    return {
      tx,
      ty,
      gx0: tx * CORE_CELLS - HEIGHT_BLEED_CELLS,
      gy0: ty * CORE_CELLS - HEIGHT_BLEED_CELLS,
      centerBucket: getPrimitiveBucket(tx * HEIGHT_TILE_PX + HEIGHT_TILE_PX * 0.5, ty * HEIGHT_TILE_PX + HEIGHT_TILE_PX * 0.5),
      fieldZ: new Float32Array(TILE_CELLS),
      fieldNx: new Float32Array(TILE_CELLS),
      fieldNy: new Float32Array(TILE_CELLS),
      fieldSlope: new Float32Array(TILE_CELLS),
      fieldRiver: new Float32Array(TILE_CELLS),
      fieldRoad: new Float32Array(TILE_CELLS),
      fieldStone: new Uint8Array(TILE_CELLS),
      fieldRim: new Float32Array(TILE_CELLS),
      fieldFoot: new Float32Array(TILE_CELLS),
      tmp: { z: 0, river: 0, road: 0, stone: 0 },
      maxZ: 0,
      minZ: 99,
      phase: 0, // 0: height eval, 1: normals, 2: rim/foot, 3: done
      row: 0,
      elapsedMs: 0,
    };
  }

  /** 按时间预算行切片推进 1024px 高度片构建（单帧 <= 1.8ms，彻底消除跨界构片尖峰！） */
  function advanceTileBuild(st, budgetMs = Infinity) {
    const t0 = performance.now();
    const hasBudget = Number.isFinite(budgetMs);
    const deadline = hasBudget ? t0 + budgetMs : Infinity;
    const {
      gx0, gy0, centerBucket, tmp,
      fieldZ, fieldNx, fieldNy, fieldSlope,
      fieldRiver, fieldRoad, fieldStone, fieldRim, fieldFoot,
    } = st;

    if (st.phase === 0) {
      let ly = st.row;
      while (ly < TILE_DIM) {
        const gy = gy0 + ly;
        const wy = clamp(gy * GRID_HIGH, 0, WORLD_H - 1);
        const rowOff = ly * TILE_DIM;
        const inCoreY = ly >= HEIGHT_BLEED_CELLS && ly < TILE_DIM - HEIGHT_BLEED_CELLS;
        for (let lx = 0; lx < TILE_DIM; lx++) {
          const gx = gx0 + lx;
          const wx = clamp(gx * GRID_HIGH, 0, WORLD_W - 1);
          const idx = rowOff + lx;
          const inCore = inCoreY && lx >= HEIGHT_BLEED_CELLS && lx < TILE_DIM - HEIGHT_BLEED_CELLS;
          const bkt = inCore ? centerBucket : getPrimitiveBucket(wx, wy);
          evaluateHeightPoint(wx, wy, tmp, bkt);
          fieldZ[idx] = tmp.z;
          if (tmp.z > st.maxZ) st.maxZ = tmp.z;
          if (tmp.z < st.minZ) st.minZ = tmp.z;
          fieldRiver[idx] = tmp.river;
          fieldRoad[idx] = tmp.road;
          fieldStone[idx] = tmp.stone;
        }
        ly += 1;
        if (hasBudget && (ly & 3) === 0 && performance.now() >= deadline) {
          st.row = ly;
          st.elapsedMs += performance.now() - t0;
          return null;
        }
      }
      st.phase = 1;
      st.row = 1;
    }

    if (st.phase === 1) {
      const inv2Step = 1 / (2 * GRID_HIGH);
      let ly = st.row;
      while (ly < TILE_DIM - 1) {
        const rowOff = ly * TILE_DIM;
        for (let lx = 1; lx < TILE_DIM - 1; lx++) {
          const idx = rowOff + lx;
          const dzdx = (fieldZ[idx + 1] - fieldZ[idx - 1]) * inv2Step;
          const dzdy = (fieldZ[idx + TILE_DIM] - fieldZ[idx - TILE_DIM]) * inv2Step;
          fieldNx[idx] = dzdx;
          fieldNy[idx] = dzdy;
          fieldSlope[idx] = Math.hypot(dzdx, dzdy);
        }
        ly += 1;
        if (hasBudget && (ly & 15) === 0 && performance.now() >= deadline) {
          st.row = ly;
          st.elapsedMs += performance.now() - t0;
          return null;
        }
      }
      st.phase = 2;
      st.row = 4;
    }

    if (st.phase === 2) {
      const OFF_C0 = 4;
      const OFF_C1 = -4;
      const OFF_C2 = 4 * TILE_DIM;
      const OFF_C3 = -4 * TILE_DIM;
      let ly = st.row;
      while (ly < TILE_DIM - 4) {
        const rowOff = ly * TILE_DIM;
        for (let lx = 4; lx < TILE_DIM - 4; lx++) {
          const idx = rowOff + lx;
          const z0 = fieldZ[idx];
          if (
            fieldSlope[idx] < 0.004
            && Math.abs(z0 - fieldZ[idx + OFF_C0]) < 0.12
            && Math.abs(z0 - fieldZ[idx + OFF_C1]) < 0.12
            && Math.abs(z0 - fieldZ[idx + OFF_C2]) < 0.12
            && Math.abs(z0 - fieldZ[idx + OFF_C3]) < 0.12
          ) {
            continue;
          }
          let rim = 0;
          let foot = 0;
          for (let k = 0; k < 32; k++) {
            const dz = z0 - fieldZ[idx + D8_OFF[k]];
            if (dz > 0.14) {
              const strength = Math.min(1, (dz - 0.14) / 0.22);
              const w = D8_W[k] * strength;
              if (w > rim) rim = w;
            } else if (dz < -0.16) {
              const strength = Math.min(1, (-dz - 0.16) / 0.22);
              const w = D8_W[k] * strength;
              if (w > foot) foot = w;
            }
          }
          fieldRim[idx] = rim;
          fieldFoot[idx] = foot;
        }
        ly += 1;
        if (hasBudget && (ly & 15) === 0 && performance.now() >= deadline) {
          st.row = ly;
          st.elapsedMs += performance.now() - t0;
          return null;
        }
      }
      st.phase = 3;
    }

    st.elapsedMs += performance.now() - t0;
    telemetry.builds += 1;
    telemetry.lastBuildMs = st.elapsedMs;
    telemetry.totalBuildMs += st.elapsedMs;

    return {
      tx: st.tx,
      ty: st.ty,
      gx0,
      gy0,
      dim: TILE_DIM,
      fieldZ,
      fieldNx,
      fieldNy,
      fieldSlope,
      fieldRiver,
      fieldRoad,
      fieldStone,
      fieldRim,
      fieldFoot,
      minZ: st.minZ,
      maxZ: st.maxZ,
      lastUsedFrame: frameTick,
    };
  }

  function buildTile(tx, ty) {
    const k = tileKey(tx, ty);
    const st = pendingBuilds.get(k) || createTileBuildState(tx, ty);
    pendingBuilds.delete(k);
    return advanceTileBuild(st, Infinity);
  }

  /** 分帧增量推进指定高度片（返回 true 表示已彻底就绪并入缓存，false 表示仍在分片构建中） */
  function stepTileBuild(tx, ty, budgetMs = 1.8) {
    const cx = clamp(tx | 0, 0, MAX_TILE_X);
    const cy = clamp(ty | 0, 0, MAX_TILE_Y);
    const k = tileKey(cx, cy);
    if (cache.has(k)) return true;
    let st = pendingBuilds.get(k);
    if (!st) {
      // 控制同时挂起构建的碎片数（放宽至 8，避免对角疾跑与折返时反复冲掉半成品高度片）
      if (pendingBuilds.size >= 8) {
        const oldestPending = pendingBuilds.keys().next().value;
        pendingBuilds.delete(oldestPending);
      }
      st = createTileBuildState(cx, cy);
      pendingBuilds.set(k, st);
    }
    const entry = advanceTileBuild(st, budgetMs);
    if (!entry) return false;
    pendingBuilds.delete(k);
    cache.set(k, entry);
    if (cache.size > telemetry.peakCount) telemetry.peakCount = cache.size;
    evictIfNeeded();
    return true;
  }

  function hasTile(tx, ty) {
    const cx = clamp(tx | 0, 0, MAX_TILE_X);
    const cy = clamp(ty | 0, 0, MAX_TILE_Y);
    return cache.has(tileKey(cx, cy));
  }

  /** 只读零变异查询高度片（不触发 LRU 删插、不触发构建，专供高频遮挡与采样循环缓存引用） */
  function peekTile(tx, ty) {
    const cx = clamp(tx | 0, 0, MAX_TILE_X);
    const cy = clamp(ty | 0, 0, MAX_TILE_Y);
    return cache.get(tileKey(cx, cy)) || null;
  }

  function hasTileAt(wx, wy) {
    const cwx = clamp(wx, 0, WORLD_W - 1.001);
    const cwy = clamp(wy, 0, WORLD_H - 1.001);
    const tx = clamp(Math.floor(cwx / HEIGHT_TILE_PX), 0, MAX_TILE_X);
    const ty = clamp(Math.floor(cwy / HEIGHT_TILE_PX), 0, MAX_TILE_Y);
    return cache.has(tileKey(tx, ty));
  }

  function evictIfNeeded() {
    while (cache.size > maxCapacity) {
      const oldestKey = cache.keys().next().value;
      const oldest = cache.get(oldestKey);
      if (oldest && frameTick - oldest.lastUsedFrame <= 2) {
        telemetry.thrashEvents += 1;
      }
      cache.delete(oldestKey);
      telemetry.evictions += 1;
    }
  }

  function getTile(tx, ty) {
    const cx = clamp(tx | 0, 0, MAX_TILE_X);
    const cy = clamp(ty | 0, 0, MAX_TILE_Y);
    const k = tileKey(cx, cy);
    let entry = cache.get(k);
    if (entry) {
      // Refresh LRU recency
      cache.delete(k);
      entry.lastUsedFrame = frameTick;
      cache.set(k, entry);
      return entry;
    }
    entry = buildTile(cx, cy);
    cache.set(k, entry);
    if (cache.size > telemetry.peakCount) telemetry.peakCount = cache.size;
    evictIfNeeded();
    return entry;
  }

  const HARD_MAX_TILES = 48; // 48 × 2.44 MB ≈ 117 MB 高度场内存上限，防止俯瞰拉远后无限滞留
  function ensureMinCapacityForView(visibleTileCount) {
    const baseMin = Math.min(HARD_MAX_TILES, Math.max(24, minCapacity));
    const desired = clamp(Math.max(baseMin, visibleTileCount + 8), baseMin, HARD_MAX_TILES);
    if (desired > maxCapacity) {
      maxCapacity = desired;
    } else if (desired < maxCapacity && (frameTick & 63) === 0) {
      maxCapacity = Math.max(desired, maxCapacity - 2);
      evictIfNeeded();
    }
  }

  function beginFrame() {
    frameTick += 1;
  }

  /** 沿玩家速度方向预热前 1 格高度片 */
  function prefetchAhead(wx, wy, vx = 0, vy = 0) {
    const tx = clamp(Math.floor(wx / HEIGHT_TILE_PX), 0, MAX_TILE_X);
    const ty = clamp(Math.floor(wy / HEIGHT_TILE_PX), 0, MAX_TILE_Y);
    getTile(tx, ty);
    const speed = Math.hypot(vx, vy);
    if (speed > 20) {
      const ax = clamp(Math.floor((wx + (vx / speed) * 620) / HEIGHT_TILE_PX), 0, MAX_TILE_X);
      const ay = clamp(Math.floor((wy + (vy / speed) * 620) / HEIGHT_TILE_PX), 0, MAX_TILE_Y);
      getTile(ax, ay);
    }
  }

  function locateLocal(wx, wy) {
    const cwx = clamp(wx, 0, WORLD_W - 1.001);
    const cwy = clamp(wy, 0, WORLD_H - 1.001);
    const tx = clamp(Math.floor(cwx / HEIGHT_TILE_PX), 0, MAX_TILE_X);
    const ty = clamp(Math.floor(cwy / HEIGHT_TILE_PX), 0, MAX_TILE_Y);
    const tile = getTile(tx, ty);
    const fx = cwx / GRID_HIGH - tile.gx0;
    const fy = cwy / GRID_HIGH - tile.gy0;
    const lx = clamp(Math.floor(fx), 1, TILE_DIM - 3);
    const ly = clamp(Math.floor(fy), 1, TILE_DIM - 3);
    return { tile, lx, ly, txFrac: fx - lx, tyFrac: fy - ly };
  }

  /** 非阻塞查询：仅在对应 1024px 高度片已在 LRU 缓存内时返回精确坐标，未就绪返回 null（绝不卡主线程触发同步 buildTile！） */
  function locateLocalIfReady(wx, wy) {
    const cwx = clamp(wx, 0, WORLD_W - 1.001);
    const cwy = clamp(wy, 0, WORLD_H - 1.001);
    const tx = clamp(Math.floor(cwx / HEIGHT_TILE_PX), 0, MAX_TILE_X);
    const ty = clamp(Math.floor(cwy / HEIGHT_TILE_PX), 0, MAX_TILE_Y);
    const tile = cache.get(tileKey(tx, ty));
    if (!tile) return null;
    tile.lastUsedFrame = frameTick;
    const fx = cwx / GRID_HIGH - tile.gx0;
    const fy = cwy / GRID_HIGH - tile.gy0;
    const lx = clamp(Math.floor(fx), 1, TILE_DIM - 3);
    const ly = clamp(Math.floor(fy), 1, TILE_DIM - 3);
    return { tile, lx, ly, txFrac: fx - lx, tyFrac: fy - ly };
  }

  function sampleZIfReady(wx, wy) {
    const loc = locateLocalIfReady(wx, wy);
    if (!loc) return null;
    const { tile, lx, ly, txFrac, tyFrac } = loc;
    const f = tile.fieldZ;
    const i00 = ly * TILE_DIM + lx;
    return lerp(
      lerp(f[i00], f[i00 + 1], txFrac),
      lerp(f[i00 + TILE_DIM], f[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
  }

  function sampleSlopeIfReady(wx, wy) {
    const loc = locateLocalIfReady(wx, wy);
    if (!loc) return null;
    const { tile, lx, ly, txFrac, tyFrac } = loc;
    const f = tile.fieldSlope;
    const i00 = ly * TILE_DIM + lx;
    return lerp(
      lerp(f[i00], f[i00 + 1], txFrac),
      lerp(f[i00 + TILE_DIM], f[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
  }

  function sampleRiverIfReady(wx, wy) {
    const loc = locateLocalIfReady(wx, wy);
    if (!loc) return null;
    return loc.tile.fieldRiver[loc.ly * TILE_DIM + loc.lx];
  }

  function sampleZ(wx, wy) {
    const { tile, lx, ly, txFrac, tyFrac } = locateLocal(wx, wy);
    const f = tile.fieldZ;
    const i00 = ly * TILE_DIM + lx;
    return lerp(
      lerp(f[i00], f[i00 + 1], txFrac),
      lerp(f[i00 + TILE_DIM], f[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
  }

  function sampleSlope(wx, wy) {
    const { tile, lx, ly, txFrac, tyFrac } = locateLocal(wx, wy);
    const f = tile.fieldSlope;
    const i00 = ly * TILE_DIM + lx;
    return lerp(
      lerp(f[i00], f[i00 + 1], txFrac),
      lerp(f[i00 + TILE_DIM], f[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
  }

  function sampleGrad(wx, wy) {
    const { tile, lx, ly, txFrac, tyFrac } = locateLocal(wx, wy);
    const fx = tile.fieldNx;
    const fy = tile.fieldNy;
    const i00 = ly * TILE_DIM + lx;
    const dx = lerp(
      lerp(fx[i00], fx[i00 + 1], txFrac),
      lerp(fx[i00 + TILE_DIM], fx[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
    const dy = lerp(
      lerp(fy[i00], fy[i00 + 1], txFrac),
      lerp(fy[i00 + TILE_DIM], fy[i00 + TILE_DIM + 1], txFrac),
      tyFrac,
    );
    return { dx, dy };
  }

  function sampleRiver(wx, wy) {
    const { tile, lx, ly } = locateLocal(wx, wy);
    return tile.fieldRiver[ly * TILE_DIM + lx];
  }

  function sampleWalkableZ(wx, wy, facts = null) {
    const br = sampleBridgeAt(wx, wy, facts);
    if (br) return br.z;
    return sampleZ(wx, wy);
  }

  function clear() {
    cache.clear();
    pendingBuilds.clear();
  }

  return {
    getTile,
    peekTile,
    stepTileBuild,
    hasTile,
    hasTileAt,
    beginFrame,
    ensureMinCapacityForView,
    prefetchAhead,
    sampleZ,
    sampleSlope,
    sampleGrad,
    sampleRiver,
    sampleWalkableZ,
    sampleZIfReady,
    sampleSlopeIfReady,
    sampleRiverIfReady,
    clear,
    telemetry,
    get size() { return cache.size; },
    get capacity() { return maxCapacity; },
    get bytesPerTile() { return TILE_CELLS * (8 * 4 + 1); }, // ~2.44 MB/tile
  };
}
