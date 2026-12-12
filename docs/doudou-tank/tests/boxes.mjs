// Independently observe rendered geometry. Inputs are boxes in local mesh space,
// including rotation and per-instance scale. AABB overlap is only a broad phase.
const V = THREE.Vector3;
const delta = new V(),
  cross = new V(),
  instance = new THREE.Matrix4(),
  world = new THREE.Matrix4();

export function box(mesh, index = -1) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox;
  const local = bounds.getCenter(new V()),
    half = bounds.getSize(new V()).multiplyScalar(0.5);
  const center = new V(),
    ext = new V(),
    axes = [new V(), new V(), new V()],
    size = [];
  return {
    name: mesh.name || mesh.parent?.name || 'test-box',
    index,
    center,
    ext,
    axes,
    size,
    update() {
      world.copy(mesh.matrixWorld);
      if (index >= 0) {
        mesh.getMatrixAt(index, instance);
        world.multiply(instance);
      }
      center.copy(local).applyMatrix4(world);
      ext.set(0, 0, 0);
      for (let i = 0; i < 3; i++) {
        const a = axes[i].setFromMatrixColumn(world, i);
        size[i] = a.length() * half.getComponent(i);
        a.normalize();
        ext.x += Math.abs(a.x) * size[i];
        ext.y += Math.abs(a.y) * size[i];
        ext.z += Math.abs(a.z) * size[i];
      }
      if (!(Number.isFinite(center.x + center.y + center.z + ext.lengthSq()) && Math.min(...size) > 0))
        throw Error('Invalid bounds on ' + this.name);
      return this;
    },
  };
}

function radius(b, a) {
  return (
    b.size[0] * Math.abs(a.dot(b.axes[0])) +
    b.size[1] * Math.abs(a.dot(b.axes[1])) +
    b.size[2] * Math.abs(a.dot(b.axes[2]))
  );
}
function overlap(a, b, axis) {
  return radius(a, axis) + radius(b, axis) - Math.abs(delta.dot(axis));
}
// Minimum separating translation of two oriented boxes, in world units.
export function penetration(a, b) {
  delta.subVectors(a.center, b.center);
  if (
    Math.abs(delta.x) >= a.ext.x + b.ext.x ||
    Math.abs(delta.y) >= a.ext.y + b.ext.y ||
    Math.abs(delta.z) >= a.ext.z + b.ext.z
  )
    return 0;
  let depth = Infinity;
  for (const axis of a.axes) {
    depth = Math.min(depth, overlap(a, b, axis));
    if (depth <= 0) return 0;
  }
  for (const axis of b.axes) {
    depth = Math.min(depth, overlap(a, b, axis));
    if (depth <= 0) return 0;
  }
  for (const u of a.axes)
    for (const v of b.axes) {
      cross.crossVectors(u, v);
      if (cross.lengthSq() < 1e-14) continue;
      depth = Math.min(depth, overlap(a, b, cross.normalize()));
      if (depth <= 0) return 0;
    }
  return depth;
}

// Clearance of a tread link over a finite plank. Interior contacts only.
export function gap(link, plank) {
  delta.subVectors(link.center, plank.center);
  for (const i of [0, 2]) {
    if (Math.abs(delta.dot(plank.axes[i])) > plank.size[i]) return Infinity;
  }
  const normal = plank.axes[1];
  return delta.dot(normal) - plank.size[1] - radius(link, normal);
}

// Finite camera-to-hub segment. A board behind the wheel cannot hide it.
const direction = new V();
export function hides(eye, point, board) {
  delta.subVectors(eye, board.center);
  direction.subVectors(point, eye);
  let start = 0,
    end = 1;
  for (let i = 0; i < 3; i++) {
    const d = direction.dot(board.axes[i]),
      p = delta.dot(board.axes[i]),
      h = board.size[i];
    if (Math.abs(d) < 1e-10) {
      if (Math.abs(p) > h) return false;
      continue;
    }
    const a = (-h - p) / d,
      b = (h - p) / d;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (start >= end) return false;
  }
  return true;
}
