// Phase 5: 全大陆 7 大流域模块统一汇总与配额校验入口
// 覆盖 6 大主流域 + 4 条过渡带（合计 26 精雕据点 / 48 轻量目标 / 12 营火 / 234 常驻敌兵 + 5 首领）

import { PLATEAU_REGION_SPEC } from './plateau.js';
import { WEST_PASS_REGION_SPEC } from './westPass.js';
import { NORTH_SNOW_REGION_SPEC } from './northSnow.js';
import { SOUTH_RIVER_REGION_SPEC } from './southRiver.js';
import { EAST_ROAD_REGION_SPEC } from './eastRoad.js';
import { CITADEL_REGION_SPEC } from './citadel.js';
import { TRANSITIONS_REGION_SPEC } from './transitions.js';
import { RAINFOREST_REGION_SPEC } from './rainforest.js';
import { GRASSLAND_REGION_SPEC } from './grassland.js';
import { THUNDER_PLATEAU_REGION_SPEC } from './thunderPlateau.js';

export const ALL_REGION_SPECS = Object.freeze([
  PLATEAU_REGION_SPEC,
  WEST_PASS_REGION_SPEC,
  NORTH_SNOW_REGION_SPEC,
  SOUTH_RIVER_REGION_SPEC,
  EAST_ROAD_REGION_SPEC,
  CITADEL_REGION_SPEC,
  TRANSITIONS_REGION_SPEC,
  RAINFOREST_REGION_SPEC,
  GRASSLAND_REGION_SPEC,
  THUNDER_PLATEAU_REGION_SPEC,
]);

export const REGION_SPEC_BY_ID = Object.freeze({
  plateau: PLATEAU_REGION_SPEC,
  west_pass: WEST_PASS_REGION_SPEC,
  north_snow: NORTH_SNOW_REGION_SPEC,
  south_river: SOUTH_RIVER_REGION_SPEC,
  east_road: EAST_ROAD_REGION_SPEC,
  citadel: CITADEL_REGION_SPEC,
  transitions: TRANSITIONS_REGION_SPEC,
  rainforest: RAINFOREST_REGION_SPEC,
  grassland: GRASSLAND_REGION_SPEC,
  thunder_plateau: THUNDER_PLATEAU_REGION_SPEC,
});

export function computeGlobalRegionSummary() {
  let strongholds = 0;
  let microbeats = 0;
  let landmarks = 0;
  let regularEnemies = 0;
  let overworldBosses = 0;
  const campfireIds = new Set();

  for (let i = 0; i < ALL_REGION_SPECS.length; i++) {
    const spec = ALL_REGION_SPECS[i];
    strongholds += (spec.strongholds || []).length;
    microbeats += (spec.microbeats || []).length;
    landmarks += (spec.landmarks || []).length;
    for (const cid of spec.campfireIds || []) campfireIds.add(cid);
    const units = [
      ...(spec.strongholds || []),
      ...(spec.microbeats || []),
      ...(spec.landmarks || []),
    ];
    for (let u = 0; u < units.length; u++) {
      for (const en of units[u].enemies || []) {
        if (en.isBoss) overworldBosses += 1;
        else regularEnemies += 1;
      }
    }
  }

  return {
    regionCount: ALL_REGION_SPECS.length,
    strongholds,
    microbeats,
    landmarks,
    campfires: campfireIds.size,
    regularEnemies,
    overworldBosses,
  };
}
