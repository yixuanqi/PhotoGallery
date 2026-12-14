// Phase E1-R4.0 · 地物生境过滤、足迹排斥求解器与 Gate E3-d 审计器（PLACEMENT_RULES v1.0 §3–§6）
// 纯逻辑、零 DOM 依赖：供各生态引擎程序化摆放与 tools/validate_world.mjs 门禁共用。

import { sampleSurfaceAt } from './surfaceTruth.js';

/** 权威资产摆放规格注册表（严格对齐 PLACEMENT_RULES.md §3.2） */
export const PROP_PLACEMENT_SPECS = Object.freeze({
  // --- 乔木层 (canopy) ---
  mother_tree_core:      Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 145, minSpacing: 60, maxSlope: 0.012, exemptClearance: true }),
  canopy_giant:          Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 46,  minSpacing: 38, maxSlope: 0.012 }),
  rainforest_banyan:     Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 42,  minSpacing: 34, maxSlope: 0.012 }),
  kapok_crimson:         Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 38,  minSpacing: 36, maxSlope: 0.012 }),
  water_cypress:         Object.freeze({ layer: 'canopy',   habitat: 'riparian',      footprintR: 26,  minSpacing: 28, maxSlope: 0.015 }),

  // --- 中层障碍与灌木 (mid) ---
  hollow_snag:           Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 32,  minSpacing: 22, maxSlope: 0.015 }),
  mossy_fallen_log:      Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 36,  minSpacing: 20, maxSlope: 0.015 }),
  jungle_ruin_wall:      Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 44,  minSpacing: 26, maxSlope: 0.014 }),
  thorny_bramble:        Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 34,  minSpacing: 16, maxSlope: 0.016 }),
  mossy_boulder:         Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 26,  minSpacing: 14, maxSlope: 0.018 }),
  weathered_shrine:      Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 22,  minSpacing: 16, maxSlope: 0.016 }),
  rainforest_palm:       Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 24,  minSpacing: 14, maxSlope: 0.016 }),
  monstera_clump:        Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 22,  minSpacing: 12, maxSlope: 0.016 }),
  giant_taro:            Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 24,  minSpacing: 14, maxSlope: 0.016 }),
  stone_lantern:         Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 16,  minSpacing: 16, maxSlope: 0.015, exemptClearance: true }),

  // --- 地被层 (ground) ---
  pitcher_plant:         Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 18,  minSpacing: 12, maxSlope: 0.016 }),
  fern_cluster:          Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 26,  minSpacing: 10, maxSlope: 0.016, roadMargin: 4 }),

  // --- 水生层 (aquatic) ---
  rainforest_lotus:      Object.freeze({ layer: 'aquatic',  habitat: 'aquatic_only',  footprintR: 24,  minSpacing: 18, maxSlope: 0.020 }),

  // --- 依附层 (attached) ---
  blossom_wisteria:      Object.freeze({
    layer: 'mid',
    habitat: 'attached',
    footprintR: 18,
    minSpacing: 24,
    maxSlope: 0.015,
    hostTypes: Object.freeze(['mother_tree_core', 'rainforest_banyan', 'canopy_giant', 'kapok_crimson', 'jungle_ruin_wall']),
  }),
  glow_mushroom:         Object.freeze({
    layer: 'ground',
    habitat: 'attached',
    footprintR: 14,
    minSpacing: 16,
    maxSlope: 0.016,
    hostTypes: Object.freeze(['mother_tree_core', 'rainforest_banyan', 'canopy_giant', 'hollow_snag', 'mossy_fallen_log', 'mossy_boulder', 'jungle_ruin_wall', 'weathered_shrine']),
  }),

  // --- 交互机关层 (interact) ---
  spore_pod:             Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 22,  minSpacing: 24, maxSlope: 0.014 }),
  bamboo_chime:          Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 24,  minSpacing: 28, maxSlope: 0.014 }),
  vine_rock:             Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 28,  minSpacing: 32, maxSlope: 0.014 }),

  // --- Phase E2 苍茫大草原专属原生物件层（严禁复用沙漠物件！） ---
  steppe_elm:            Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 38,  minSpacing: 34, maxSlope: 0.014 }),
  steppe_relay_ruin:     Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 48,  minSpacing: 26, maxSlope: 0.014 }),
  steppe_earth_wall:     Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 40,  minSpacing: 22, maxSlope: 0.015 }),
  steppe_wagon:          Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 34,  minSpacing: 20, maxSlope: 0.015 }),
  steppe_hitching_post:  Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 18,  minSpacing: 16, maxSlope: 0.015 }),
  steppe_tall_grass:     Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 26,  minSpacing: 10, maxSlope: 0.016, roadMargin: 4 }),
  steppe_wildflower:     Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 18,  minSpacing: 10, maxSlope: 0.016, roadMargin: 4 }),
  steppe_weeping_willow: Object.freeze({ layer: 'canopy',   habitat: 'riparian',      footprintR: 28,  minSpacing: 28, maxSlope: 0.016 }),
  steppe_reed_bed:       Object.freeze({ layer: 'ground',   habitat: 'riparian',      footprintR: 24,  minSpacing: 12, maxSlope: 0.018 }),
  steppe_ferry_pier:     Object.freeze({ layer: 'mid',      habitat: 'riparian',      footprintR: 24,  minSpacing: 18, maxSlope: 0.016 }),
  steppe_hay_bale:       Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 20,  minSpacing: 22, maxSlope: 0.016 }),
  steppe_windmill_ruin:  Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 46,  minSpacing: 32, maxSlope: 0.014 }),
  steppe_sheepfold_fence:Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 32,  minSpacing: 16, maxSlope: 0.016 }),
  steppe_banner_pole:    Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 20,  minSpacing: 24, maxSlope: 0.015 }),
  steppe_trilithon:      Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 48,  minSpacing: 34, maxSlope: 0.014 }),
  steppe_megalith:       Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 34,  minSpacing: 26, maxSlope: 0.014 }),
  steppe_prayer_cairn:   Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 24,  minSpacing: 20, maxSlope: 0.015 }),

  // --- Phase E3 (N1) 紫电雷台专属原生物件层（严禁复用沙漠/雨林/草原物件！） ---
  thunder_temple_ruin:   Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 48,  minSpacing: 34, maxSlope: 0.014 }),
  thunder_charred_tree:  Object.freeze({ layer: 'canopy',   habitat: 'dry_land_only', footprintR: 36,  minSpacing: 30, maxSlope: 0.014 }),
  basalt_spire:          Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 28,  minSpacing: 22, maxSlope: 0.015 }),
  thunder_pillar:        Object.freeze({ layer: 'mid',      habitat: 'dry_land_only', footprintR: 26,  minSpacing: 24, maxSlope: 0.015 }),
  copper_conductor:      Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 24,  minSpacing: 28, maxSlope: 0.015 }),
  thunder_bell:          Object.freeze({ layer: 'interact', habitat: 'dry_land_only', footprintR: 22,  minSpacing: 26, maxSlope: 0.015 }),
  magnet_vein:           Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 28,  minSpacing: 16, maxSlope: 0.016, roadMargin: 6 }),
  thunder_scree_rock:    Object.freeze({ layer: 'ground',   habitat: 'dry_land_only', footprintR: 20,  minSpacing: 12, maxSlope: 0.016, roadMargin: 6 }),

  // --- 高空悬垂层 (overhead) ---
  hanging_liana_curtain: Object.freeze({
    layer: 'overhead',
    habitat: 'overhead',
    footprintR: 20,
    minSpacing: 42,
    maxSlope: 0.025,
    canopyHosts: Object.freeze(['canopy_giant', 'rainforest_banyan', 'mother_tree_core', 'kapok_crimson']),
  }),
});

export function getPlacementSpec(type) {
  return PROP_PLACEMENT_SPECS[type] || null;
}

/** 校验单个地物是否满足 PLACEMENT_RULES §3 & §6 全部生境与空间约束 */
export function validateSinglePlacement(prop, surf, {
  neighborsSameLayer = [],
  allHosts = [],
  strictMode = false,
} = {}) {
  const spec = getPlacementSpec(prop.type);
  if (!spec) return { ok: true, violations: [] };

  const sc = prop.scale || 1.0;
  const fpR = spec.footprintR * Math.min(1.25, Math.max(0.75, sc * 0.9));
  const violations = [];

  // 1) 生境水陆硬校验（E3-d-1 ~ E3-d-4）
  if (spec.habitat === 'dry_land_only') {
    const minDry = fpR + 20;
    if (surf.waterSignedDist < minDry) {
      violations.push({
        rule: 'E3-d-1',
        msg: `dry_land_only [${prop.id}:${prop.type}] in/too close to water (${surf.waterBodyId || 'water'}, waterSD=${surf.waterSignedDist.toFixed(1)} < ${minDry.toFixed(1)})`,
      });
    }
    const roadM = spec.roadMargin != null ? spec.roadMargin : 12;
    if (surf.surface === 'bridge' || surf.roadSignedDist < fpR + roadM) {
      violations.push({
        rule: 'E3-d-5',
        msg: `dry_land_only [${prop.id}:${prop.type}] encroaches bridge/road (surface=${surf.surface}, roadSD=${surf.roadSignedDist.toFixed(1)})`,
      });
    }
  } else if (spec.habitat === 'aquatic_only') {
    const maxWaterSd = -(fpR + 8);
    if (surf.waterSignedDist > maxWaterSd) {
      violations.push({
        rule: 'E3-d-2',
        msg: `aquatic_only [${prop.id}:${prop.type}] on dry land/shore (waterSD=${surf.waterSignedDist.toFixed(1)} > ${maxWaterSd.toFixed(1)})`,
      });
    }
    if (surf.surface === 'bridge' || surf.roadSignedDist < fpR + 14) {
      violations.push({
        rule: 'E3-d-5',
        msg: `aquatic_only [${prop.id}:${prop.type}] blocks bridge/crossing (roadSD=${surf.roadSignedDist.toFixed(1)})`,
      });
    }
  } else if (spec.habitat === 'riparian') {
    const lo = strictMode ? -35 : -40;
    const hi = strictMode ? 35 : 45;
    if (surf.waterSignedDist < lo || surf.waterSignedDist > hi) {
      violations.push({
        rule: 'E3-d-3',
        msg: `riparian [${prop.id}:${prop.type}] outside shore band [${lo}, ${hi}] (waterSD=${surf.waterSignedDist.toFixed(1)})`,
      });
    }
    if (surf.surface === 'bridge' || surf.roadSignedDist < fpR + 16) {
      violations.push({
        rule: 'E3-d-5',
        msg: `riparian [${prop.id}:${prop.type}] blocks bridge/road (roadSD=${surf.roadSignedDist.toFixed(1)})`,
      });
    }
  } else if (spec.habitat === 'attached') {
    if (surf.waterSignedDist < fpR + 10) {
      violations.push({
        rule: 'E3-d-4',
        msg: `attached [${prop.id}:${prop.type}] placed in water (waterSD=${surf.waterSignedDist.toFixed(1)} < ${(fpR + 10).toFixed(1)})`,
      });
    }
    const maxHostPad = strictMode ? 55 : 65;
    let foundHost = false;
    for (let i = 0; i < allHosts.length; i++) {
      const h = allHosts[i];
      if (!h || h === prop || !spec.hostTypes.includes(h.type)) continue;
      const hSpec = getPlacementSpec(h.type);
      const hR = (hSpec ? hSpec.footprintR : 32) * (h.scale || 1.0);
      const d = Math.hypot(prop.x - h.x, prop.y - h.y);
      if (d <= hR + maxHostPad) {
        foundHost = true;
        break;
      }
    }
    if (!foundHost) {
      violations.push({
        rule: 'E3-d-4',
        msg: `attached [${prop.id}:${prop.type}] floating without valid host within hostR+${maxHostPad}px`,
      });
    }
  } else if (spec.habitat === 'overhead') {
    let hasCanopy = false;
    for (let i = 0; i < allHosts.length; i++) {
      const h = allHosts[i];
      if (!h || h === prop || !spec.canopyHosts.includes(h.type)) continue;
      if (Math.hypot(prop.x - h.x, prop.y - h.y) <= 260) {
        hasCanopy = true;
        break;
      }
    }
    if (!hasCanopy) {
      violations.push({
        rule: 'E3-d-4',
        msg: `overhead [${prop.id}:${prop.type}] hanging in open sky with no canopy host within 260px`,
      });
    }
    if (surf.clearanceDist < 60) {
      violations.push({
        rule: 'E3-d-5',
        msg: `overhead [${prop.id}:${prop.type}] obstructs clearance zone (${surf.clearanceId})`,
      });
    }
  }

  // 2) 净空带守卫（排除显式豁免的地标本身，如母树核心与紧邻营火的石灯）
  if (!spec.exemptClearance && spec.habitat !== 'overhead' && spec.habitat !== 'aquatic_only') {
    if (surf.clearanceDist < fpR) {
      violations.push({
        rule: 'E3-d-5',
        msg: `[${prop.id}:${prop.type}] intrudes clearance zone ${surf.clearanceId || ''} (clearanceDist=${surf.clearanceDist.toFixed(1)} < ${fpR.toFixed(1)})`,
      });
    }
  }

  // 3) 同层足迹排斥检查（E3-d-5）
  for (let i = 0; i < neighborsSameLayer.length; i++) {
    const other = neighborsSameLayer[i];
    if (!other || other === prop || other.id === prop.id) continue;
    const oSpec = getPlacementSpec(other.type);
    if (!oSpec || oSpec.layer !== spec.layer) continue;
    const oR = oSpec.footprintR * Math.min(1.25, Math.max(0.75, (other.scale || 1.0) * 0.9));
    const minReq = fpR + oR + Math.min(spec.minSpacing, oSpec.minSpacing) * 0.5;
    const d = Math.hypot(prop.x - other.x, prop.y - other.y);
    if (d < minReq) {
      violations.push({
        rule: 'E3-d-5',
        msg: `footprint overlap (${prop.id}:${prop.type} x ${other.id}:${other.type}, dist=${d.toFixed(1)} < ${minReq.toFixed(1)})`,
      });
      break;
    }
  }

  return { ok: violations.length === 0, violations };
}

/**
 * 确定性生境过滤与同层空间哈希足迹排斥求解器（PLACEMENT_RULES §4）
 * 供 Phase E1-R4.1 ~ R4.5 及后续草原/雷台逐亚区精修调用。
 */
export function createPlacementSolver({ heightCache = null, includeMacroRivers = true } = {}) {
  const CELL = 160;
  const buckets = new Map();
  const placedAll = [];

  const cellKey = (cx, cy) => `${cx},${cy}`;

  function insertIntoGrid(prop) {
    const cx = Math.floor(prop.x / CELL);
    const cy = Math.floor(prop.y / CELL);
    const key = cellKey(cx, cy);
    let arr = buckets.get(key);
    if (!arr) { arr = []; buckets.set(key, arr); }
    arr.push(prop);
    placedAll.push(prop);
  }

  function queryNearby(x, y, radCells = 2) {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    const out = [];
    for (let dy = -radCells; dy <= radCells; dy++) {
      for (let dx = -radCells; dx <= radCells; dx++) {
        const arr = buckets.get(cellKey(cx + dx, cy + dy));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) out.push(arr[i]);
      }
    }
    return out;
  }

  /** 注册人工策划的固定点位（不移动坐标，供后续程序化摆放排斥或依附） */
  function addFixed(prop) {
    insertIntoGrid(prop);
    return prop;
  }

  /**
   * 尝试按生境约束与足迹排斥放置一个程序化物件：
   * - 若初始点不合法且 resample=true，则在半径 [24..maxRadius] 沿阿基米德螺旋最多重试 maxAttempts 次；
   * - 若全部失败则宁缺毋滥返回 null。
   */
  function tryPlace(prop, { resample = true, maxAttempts = 12, maxRadius = 180 } = {}) {
    const baseX = prop.x;
    const baseY = prop.y;
    const attempts = resample ? maxAttempts : 1;

    for (let attempt = 0; attempt < attempts; attempt++) {
      let cx = baseX;
      let cy = baseY;
      if (attempt > 0) {
        const u = attempt / attempts;
        const rad = 24 + u * (maxRadius - 24);
        const ang = attempt * 2.3999632 + (baseX * 0.013 + baseY * 0.017);
        cx = Math.round(baseX + Math.cos(ang) * rad);
        cy = Math.round(baseY + Math.sin(ang) * rad);
      }
      const cand = { ...prop, x: cx, y: cy };
      const surf = sampleSurfaceAt(cx, cy, { heightCache, includeMacroRivers });
      const near = queryNearby(cx, cy, 2);
      const res = validateSinglePlacement(cand, surf, {
        neighborsSameLayer: near,
        allHosts: near,
        strictMode: true,
      });
      if (res.ok) {
        if (heightCache && cand.terrainZ == null) cand.terrainZ = surf.z;
        insertIntoGrid(cand);
        return cand;
      }
    }
    return null;
  }

  return {
    placedAll,
    addFixed,
    tryPlace,
    queryNearby,
  };
}

/**
 * 全量 Gate E3-d 地物水陆与空间排斥审计器（供 validate_world.mjs 调用）
 */
export function auditWorldPlacements(props, {
  heightCache = null,
  includeMacroRivers = false,
  subRegionResolver = null,
} = {}) {
  const CELL = 180;
  const grid = new Map();
  const keyOf = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const k = keyOf(p.x, p.y);
    let arr = grid.get(k);
    if (!arr) { arr = []; grid.set(k, arr); }
    arr.push(p);
  }

  const getNear = (x, y) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    const out = [];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const arr = grid.get(`${cx + dx},${cy + dy}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) out.push(arr[i]);
      }
    }
    return out;
  };

  const byRule = { 'E3-d-1': 0, 'E3-d-2': 0, 'E3-d-3': 0, 'E3-d-4': 0, 'E3-d-5': 0 };
  const bySubRegion = {};
  const allViolations = [];

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || !getPlacementSpec(p.type)) continue;
    const surf = sampleSurfaceAt(p.x, p.y, { heightCache, includeMacroRivers });
    const near = getNear(p.x, p.y);
    const subId = subRegionResolver ? (subRegionResolver(p.x, p.y, surf.z)?.id || 'unknown') : 'all';
    if (!bySubRegion[subId]) {
      bySubRegion[subId] = { checked: 0, violations: 0, byRule: { 'E3-d-1': 0, 'E3-d-2': 0, 'E3-d-3': 0, 'E3-d-4': 0, 'E3-d-5': 0 }, samples: [] };
    }
    bySubRegion[subId].checked += 1;

    const res = validateSinglePlacement(p, surf, {
      neighborsSameLayer: near,
      allHosts: near,
      strictMode: false,
    });
    if (!res.ok) {
      for (let v = 0; v < res.violations.length; v++) {
        const viol = res.violations[v];
        byRule[viol.rule] = (byRule[viol.rule] || 0) + 1;
        bySubRegion[subId].violations += 1;
        bySubRegion[subId].byRule[viol.rule] = (bySubRegion[subId].byRule[viol.rule] || 0) + 1;
        const entry = {
          subRegion: subId,
          rule: viol.rule,
          id: p.id,
          type: p.type,
          x: Math.round(p.x),
          y: Math.round(p.y),
          msg: viol.msg,
        };
        allViolations.push(entry);
        if (bySubRegion[subId].samples.length < 6) {
          bySubRegion[subId].samples.push(entry);
        }
      }
    }
  }

  return {
    totalChecked: Object.values(bySubRegion).reduce((a, b) => a + b.checked, 0),
    totalViolations: allViolations.length,
    byRule,
    bySubRegion,
    samples: allViolations.slice(0, 20),
  };
}
