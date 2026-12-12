import { MATERIALS as M, makeStorybookMat, createPaintedBrushTexture } from './paint.js';

export const color = (hex) => makeStorybookMat(hex, true);
export const mat = {
  ...M,
  lime: color(0x98ce58),
  leaf: color(0x408951),
  pine: color(0x387465),
  shadow: color(0x4b7662),
  blush: color(0xf38482),
  peach: color(0xffbb8e),
  brown: color(0x805033),
  bright: color(0xfff5d3),
  teal: color(0x3ca99a),
  berry: color(0xda5345),
  sand: color(0xe7be7b),
  ochre: color(0xe5a94b),
  boards: makeStorybookMat(createPaintedBrushTexture('#d89856', '#b26c39', '#ffce86')),
  river: makeStorybookMat(createPaintedBrushTexture('#61bdce', '#4499b7', '#99ebdb')),
  foam: new THREE.MeshBasicMaterial({ color: 0xc2f1e4 }),
  pond: color(0x4fb1b8),
  pad: color(0x88bd50),
  stone: color(0x869f85),
};
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Group();
  parent.add(o);
  o.position.set(x, y, z);
  return o;
}
const shapes = {
  box: new THREE.BoxGeometry(),
  oval: new THREE.SphereGeometry(1, 14, 10),
  bud: new THREE.SphereGeometry(1, 6, 4),
  post: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.CylinderGeometry(0.1, 1, 1, 16),
};
export function add(parent, shape, m, x, y, z, w, h, d, angle = 0, rx = 0, ry = 0) {
  const o = new THREE.Mesh(typeof shape === 'string' ? shapes[shape] : shape, m);
  parent.add(o);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, angle);
  o.scale.set(w, h, d);
  o.castShadow = o.receiveShadow = true;
  return o;
}
// Batch static siblings without touching the articulated groups beside them.
export function batch(parent) {
  const byMaterial = new Map();
  for (const o of parent.children.slice()) {
    if (!o.isMesh || o.isInstancedMesh || o.children.length) continue;
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, new Map());
    const byShape = byMaterial.get(o.material);
    if (!byShape.has(o.geometry)) byShape.set(o.geometry, []);
    byShape.get(o.geometry).push(o);
  }
  for (const [m, byShape] of byMaterial)
    for (const [shape, objects] of byShape) {
      if (objects.length < 2) continue;
      const mesh = new THREE.InstancedMesh(shape, m, objects.length);
      mesh.castShadow = objects.some((o) => o.castShadow);
      mesh.receiveShadow = true;
      objects.forEach((o, i) => {
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        parent.remove(o);
      });
      parent.add(mesh);
    }
  return parent;
}
