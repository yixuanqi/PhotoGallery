// Existing Songxi terrain, metres and degrees from +Z. These are reset poses
// and measurement targets only. The driver supplies every control input.
export const TRACTION_ROUTES = Object.freeze({
  sand: Object.freeze({ label: '黄沙坡控油', x: -32.311, z: 3.776, yaw: 118.25, distanceM: 6 }),
  brake: Object.freeze({ label: '硬地直刹', x: -11, z: 21.5, yaw: 180, entrySpeedMps: 2 }),
  turn: Object.freeze({ label: '转向制动', x: -11, z: 20.5, yaw: 180, entrySpeedMps: 2 })
});
