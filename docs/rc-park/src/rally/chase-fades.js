// Every recorded range consists of complete, non-shared faces in the static
// world-space bake. The opaque draw and the small blended patch are visual
// only. In particular neither owns the mesh submitted to Ammo.
function patch(pc, app, batch, part, parent, material) {
  const {positions, colors, uv} = batch;
  const indices = batch.indices.slice(part.start, part.end);
  const first = Math.min(...indices), end = 1 + Math.max(...indices);
  const p = positions.slice(first * 3, end * 3);
  for (let i = 0; i < indices.length; i++) indices[i] -= first;
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(p);
  mesh.setNormals(pc.calculateNormals(p, indices));
  if (colors) mesh.setColors32(new Uint8Array(colors.slice(first * 4, end * 4)));
  if (uv) mesh.setUvs(0, uv.slice(first * 2, end * 2));
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const local = material.clone();
  local.blendType = pc.BLEND_NORMAL;
  local.depthWrite = true;
  local.update();
  const node = new pc.Entity('Chase fade ' + part.id, app);
  parent.addChild(node);
  node.addComponent('render', {
    meshInstances:[new pc.MeshInstance(mesh, local, node)], castShadows:false
  });
  return {node, local};
}

function obstacle({positions:p, indices:q}, {id,kind,start,end}) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = start; i < end; i++) {
    const j = q[i] * 3;
    minX = Math.min(minX, p[j]); maxX = Math.max(maxX, p[j]);
    minY = Math.min(minY, p[j+1]); maxY = Math.max(maxY, p[j+1]);
    minZ = Math.min(minZ, p[j+2]); maxZ = Math.max(maxZ, p[j+2]);
  }
  return {id, kind, start, end, minX, maxX, minY, maxY, minZ, maxZ};
}

export function createChaseFades(pc, app) {
  const obstacles = [], layers = new Map();
  const ray = new pc.Ray(), tri = new pc.Tri(), hit = new pc.Vec3();
  let solids;

  // A broad-phase overlap with the box of a tapered rock, trunk or an open
  // rail is not itself a sight hit. Intersect the original triangles, even
  // after the render indices of this object have temporarily been masked.
  function sightDistance({start,end}, from, to) {
    const {positions:p, indices:q} = solids;
    ray.origin.copy(from);
    ray.direction.sub2(to, from);
    const length = ray.direction.length();
    ray.direction.normalize();
    let best = Infinity;
    for (let i = start; i < end; i += 3) {
      const a = 3*q[i], b = 3*q[i+1], c = 3*q[i+2];
      tri.v0.set(p[a],p[a+1],p[a+2]);
      tri.v1.set(p[b],p[b+1],p[b+2]);
      tri.v2.set(p[c],p[c+1],p[c+2]);
      if (tri.intersectsRay(ray,hit)) best = Math.min(best,hit.distance(ray.origin));
    }
    return best <= length ? best : Infinity;
  }

  function add(batch, mesh, entity, material) {
    if (batch.solid) solids = batch;
    let visible;
    for (const part of batch.parts) {
      if (batch.solid) obstacles.push(obstacle(batch, part));
      if (part.kind === 'wall') continue;
      if (!layers.has(part.id)) layers.set(part.id, []);
      let overlay;
      layers.get(part.id).push(opacity => {
        const active = opacity < 1;
        if (!overlay && !active) return;
        if (!overlay) {
          overlay = patch(pc, app, batch, part, entity, material);
          overlay.node.enabled = false;
        }
        if (active) overlay.local.opacity = opacity;
        if (overlay.node.enabled === active) return;
        overlay.node.enabled = active;
        // Update only on entering/leaving a fade. Other objects in the same
        // material batch keep their original vertex data, indices and texture.
        visible ??= batch.indices.slice();
        for (let i = part.start; i < part.end; i++) visible[i] = active ? 0 : batch.indices[i];
        mesh.setIndices(visible);
        mesh.update(pc.PRIMITIVE_TRIANGLES);
      });
    }
  }
  function set(id, opacity) {
    for (const update of layers.get(id)) update(opacity);
  }
  return {add, obstacles, set, sightDistance};
}
