// Generic 1024x1024 spatial hash grid for terrain primitives, POIs, and 260+ streaming entities.

export function createSpatialHash(cellSize = 1024) {
  const cells = new Map();

  function keyOf(cx, cy) {
    return `${cx},${cy}`;
  }

  function insertPoint(item, x, y) {
    const cx = Math.floor(x / cellSize);
    const cy = Math.floor(y / cellSize);
    const k = keyOf(cx, cy);
    let bucket = cells.get(k);
    if (!bucket) {
      bucket = [];
      cells.set(k, bucket);
    }
    bucket.push(item);
    return k;
  }

  function insertBounds(item, minX, minY, maxX, maxY) {
    const cx0 = Math.floor(minX / cellSize);
    const cx1 = Math.floor(maxX / cellSize);
    const cy0 = Math.floor(minY / cellSize);
    const cy1 = Math.floor(maxY / cellSize);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const k = keyOf(cx, cy);
        let bucket = cells.get(k);
        if (!bucket) {
          bucket = [];
          cells.set(k, bucket);
        }
        bucket.push(item);
      }
    }
  }

  function queryRect(minX, minY, maxX, maxY) {
    const cx0 = Math.floor(minX / cellSize);
    const cx1 = Math.floor(maxX / cellSize);
    const cy0 = Math.floor(minY / cellSize);
    const cy1 = Math.floor(maxY / cellSize);
    const seen = new Set();
    const out = [];
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const bucket = cells.get(keyOf(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const it = bucket[i];
          if (!seen.has(it)) {
            seen.add(it);
            out.push(it);
          }
        }
      }
    }
    return out;
  }

  function queryRadius(x, y, radius) {
    const cands = queryRect(x - radius, y - radius, x + radius, y + radius);
    const r2 = radius * radius;
    const out = [];
    for (let i = 0; i < cands.length; i++) {
      const it = cands[i];
      const dx = (it.x ?? 0) - x;
      const dy = (it.y ?? 0) - y;
      if (dx * dx + dy * dy <= r2) out.push(it);
    }
    return out;
  }

  function getCell(cx, cy) {
    return cells.get(keyOf(cx, cy)) || null;
  }

  function clear() {
    cells.clear();
  }

  return {
    cellSize,
    insertPoint,
    insertBounds,
    queryRect,
    queryRadius,
    getCell,
    clear,
    get cellCount() { return cells.size; },
  };
}
