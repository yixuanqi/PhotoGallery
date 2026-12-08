// Unified terrainZ (elevation layer units) vs airZ (vertical pixels above ground) contract.
// Single source of truth: imports CLIFF_H (152 px) from continentSpec.js so all rigs,
// shadows, telegraphs, props, and VFX align pixel-for-pixel with the 2.5D cliff walls.

import { CLIFF_H } from '../terrain/continentSpec.js';

export const CONTINUOUS_CLIFF_H = CLIFF_H;
export const LEGACY_ELEV_UNIT_PX = CONTINUOUS_CLIFF_H;

/** Sync legacy mirror fields (elevation, groundZ, z) from authoritative (terrainZ, airZ). */
export function syncActorHeightMirrors(actor, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return;
  const tz = Number.isFinite(actor.terrainZ) ? actor.terrainZ : (actor.elevation || 0);
  const az = Math.max(0, Number.isFinite(actor.airZ) ? actor.airZ : 0);
  actor.terrainZ = tz;
  actor.airZ = az;
  actor.elevation = Math.round(tz);
  actor.groundZ = tz * unitPx;
  actor.z = actor.groundZ + az;
}

export function initActorHeight(actor, terrainZ = 0, airZ = 0, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return;
  actor.terrainZ = Number.isFinite(terrainZ) ? terrainZ : 0;
  actor.airZ = Math.max(0, Number.isFinite(airZ) ? airZ : 0);
  actor.vz = 0;
  actor.airborne = actor.airZ > 0.5;
  syncActorHeightMirrors(actor, unitPx);
  actor.elevVisual = actor.z;
}

export function getActorTerrainZ(actor, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return 0;
  if (Number.isFinite(actor.terrainZ)) return actor.terrainZ;
  if (Number.isFinite(actor.groundZ) && unitPx > 0) return actor.groundZ / unitPx;
  return Number.isFinite(actor.elevation) ? actor.elevation : 0;
}

export function getActorAirZ(actor, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return 0;
  if (Number.isFinite(actor.airZ)) return Math.max(0, actor.airZ);
  const g = getActorTerrainZ(actor, unitPx) * unitPx;
  const z = Number.isFinite(actor.z) ? actor.z : g;
  return Math.max(0, z - g);
}

export function setActorTerrainZ(actor, terrainZ, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return;
  actor.terrainZ = Number.isFinite(terrainZ) ? terrainZ : 0;
  syncActorHeightMirrors(actor, unitPx);
}

export function setActorAirZ(actor, airZ, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return;
  actor.airZ = Math.max(0, Number.isFinite(airZ) ? airZ : 0);
  syncActorHeightMirrors(actor, unitPx);
}

/** Total vertical visual lift in pixels (terrainZ * unitPx + airZ). */
export function getActorVisualLiftPx(actor, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return 0;
  if (Number.isFinite(actor.elevVisual)) return actor.elevVisual;
  return getActorTerrainZ(actor, unitPx) * unitPx + getActorAirZ(actor, unitPx);
}

export function getActorScreenY(actor, unitPx = LEGACY_ELEV_UNIT_PX) {
  if (!actor) return 0;
  return actor.y - getActorVisualLiftPx(actor, unitPx);
}

/** Check whether two actors are close enough in terrainZ / total Z for melee interaction. */
export function isCombatHeightCompatible(
  a,
  b,
  { maxTerrainZDiff = 0.48, maxTotalPxDiff = 34, unitPx = LEGACY_ELEV_UNIT_PX } = {},
) {
  const tza = getActorTerrainZ(a, unitPx);
  const tzb = getActorTerrainZ(b, unitPx);
  const za = tza * unitPx + getActorAirZ(a, unitPx);
  const zb = tzb * unitPx + getActorAirZ(b, unitPx);
  return Math.abs(tza - tzb) <= maxTerrainZDiff || Math.abs(za - zb) <= maxTotalPxDiff;
}

export function isSameTerrainLayer(a, b, maxDiff = 0.45, unitPx = LEGACY_ELEV_UNIT_PX) {
  return Math.abs(getActorTerrainZ(a, unitPx) - getActorTerrainZ(b, unitPx)) <= maxDiff;
}
