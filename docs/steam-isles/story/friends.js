import { makeStorybookMat } from './paint.js';

// Match docs/doudou-tank/src/ducks.js. Bake the painted ovals of one moving
// part into a shared indexed mesh with the original four-step ramp.
const coat = makeStorybookMat(0xffffff, true);
coat.vertexColors = true;

export function part(parent, x, y, z, draw) {
  const position = [], normal = [], color = [], indices = [];
  function oval(hex, x, y, z, w, h, d, tilt = 0, segments = 12, yaw = 0) {
    const g = new THREE.SphereGeometry(1, segments, Math.max(6, Math.round(segments * 0.7)));
    g.scale(w, h, d).rotateZ(tilt).rotateY(yaw).translate(x, y, z);
    const c = new THREE.Color(hex);
    const offset = position.length / 3;
    for (const i of g.index.array) indices.push(offset + i);
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
    g.dispose();
  }
  draw(oval);
  const shape = new THREE.BufferGeometry();
  shape.setIndex(indices);
  for (const [name, data] of Object.entries({ position, normal, color })) {
    shape.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
  }
  const mesh = new THREE.Mesh(shape, coat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
