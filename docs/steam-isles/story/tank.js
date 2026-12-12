// Adapted from docs/doudou-tank/src/tank.js. Keep the storybook silhouette
// and contact path, leaving the independently moving parts to bay/carriage.js.
// Local +X points forwards and y=0 is the meadow surface.

export function deckGeometry() {
  // A broad, unobstructed strip of cream enamel, including the bevel in its size.
  const shape = new THREE.Shape();
  const x = 2.28,
    z = 0.445,
    r = 0.15;
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.quadraticCurveTo(x, -z, x, -z + r);
  shape.lineTo(x, z - r);
  shape.quadraticCurveTo(x, z, x - r, z);
  shape.lineTo(-x + r, z);
  shape.quadraticCurveTo(-x, z, -x, z - r);
  shape.lineTo(-x, -z + r);
  shape.quadraticCurveTo(-x, -z, -x + r, -z);
  const board = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 6,
  });
  board.rotateX(-Math.PI / 2);
  return board;
}

export function hullGeometry() {
  // Round the nose and corners of the painted shell.
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.95, -0.2);
  hullShape.lineTo(1.52, -0.2);
  hullShape.quadraticCurveTo(2.24, -0.05, 2.18, 0.24);
  hullShape.quadraticCurveTo(2.05, 0.48, 1.45, 0.48);
  hullShape.lineTo(-1.78, 0.48);
  hullShape.quadraticCurveTo(-2.18, 0.45, -2.15, 0.12);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    steps: 1,
    depth: 1.78 - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 4,
  });
  hullGeo.translate(0, 0, -(1.78 - 0.16) * 0.5);
  return hullGeo;
}

// The belt moves from nose to tail on the ground. Sample by arc length so
// the spacing stays uniform on the round ends as well as the straight runs.
export function treadPath() {
  const path = [];
  let length = 0;
  function point(x, y) {
    if (path.length) {
      const prev = path[path.length - 1];
      length += Math.hypot(x - prev.x, y - prev.y);
      prev.angle = Math.atan2(y - prev.y, x - prev.x);
    }
    path.push({ x, y, at: length });
  }
  function arc(x, y, radius, start, end) {
    for (let i = 0; i <= 14; i++) {
      const a = start + ((end - start) * i) / 14;
      point(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
  }
  arc(-2.06, 0.76, 0.354, Math.PI / 2, Math.PI * 1.35);
  point(-1.38, 0.053);
  point(1.38, 0.053);
  arc(2.08, 0.72, 0.314, -Math.PI * 0.35, Math.PI / 2);
  point(1.05, 1.104);
  point(0, 1.078);
  point(-1.05, 1.104);
  point(path[0].x, path[0].y);
  return { path, length };
}
