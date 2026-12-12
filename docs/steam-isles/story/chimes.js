// Decorative enamel bells fixed to the little islands, outside the pitch.
import { add, color, group, mat as M } from './kit.js';

const paints = [color(0xe66f55), M.teal];
const edges = [M.berry, M.pine];
const cream = M.bright, gold = color(0xf4bd47);
const enamel = color(0xffffff);
enamel.vertexColors = true;
const pi = Math.PI;
const timber = color(0xb87c4c), stone = color(0xe5dccb);
const rim = new THREE.TorusGeometry(1, .054, 5, 18);
const loop = new THREE.TorusGeometry(.165, .036, 6, 18);
const cup = new THREE.LatheGeometry([
  [0, -.55], [.42, -.74], [.7, -1.48], [.82, -1.48], [.82, -1.39], [.68, -1.2],
  [.64, -.82], [.57, -.64], [.44, -.49], [.25, -.39], [0, -.37],
].map(([r, y]) => new THREE.Vector2(r, y)), 18);

// Bake each hinged ornament into one vertex-coloured mesh, retaining the toon gradient.
function bake(root, material = enamel) {
  const position = [], normal = [], color = [], indices = [];
  for (const part of root.children) {
    part.updateMatrix();
    const mesh = part.geometry.clone().applyMatrix4(part.matrix);
    const base = position.length / 3;
    position.push(...mesh.attributes.position.array);
    normal.push(...mesh.attributes.normal.array);
    const { r, g, b } = part.material.color;
    for (let i = 0; i < mesh.attributes.position.count; i++) color.push(r, g, b);
    for (const i of mesh.index.array) indices.push(base + i);
    mesh.dispose();
  }
  root.clear();
  const mesh = new THREE.BufferGeometry();
  mesh.setIndex(indices);
  for (const [key, data] of Object.entries({ position, normal, color }))
    mesh.setAttribute(key, new THREE.Float32BufferAttribute(data, 3));
  return add(root, mesh, material, 0, 0, 0, 1, 1, 1);
}

function stand(root, paint) {
  const frame = group(root);
  add(frame,'post',stone,1.65,.16,0,.44,.34,.44);
  add(frame,'post',timber,1.65,2.16,0,.15,4.39,.15);
  add(frame,'box',timber,.6,4.04,0,3.05,.21,.23);
  add(frame,'box',timber,1.28,3.67,0,.19,1.16,.16,.785);
  for (const h of [.55,.74,3.18,4.28]) add(frame,'post',cream,1.65,h,0,.166,.099,.166);
  add(frame,'oval',paint,1.65,4.43,0,.21,.22,.21);
  for (const end of [-.97,2.11]) add(frame,'oval',gold,end,4.04,0,.17,.17,.17);
  bake(frame);
}

function charm(arm, i) {
  const paint = paints[i], edge = edges[i];
  const body = group(arm);
  add(body, 'post', M.brown, 0, -.13, 0, .032, .26, .032);
  add(body, loop, gold, 0, -.25, 0, 1, 1, 1);
  add(body, cup, paint, 0, 0, 0, 1, 1, 1);
  add(body, rim, edge, 0, -1.45, 0, .824, .824, 1.12, 0, pi / 2);
  add(body, rim, cream, 0, -1.35, 0, .783, .783, .87, 0, pi / 2);
  add(body, rim, cream, 0, -1.23, 0, .71, .71, .32, 0, pi / 2);
  add(body, 'oval', cream, -.35, -.68, .43, .077, .16, .073, -.56);
  add(body, 'bud', cream, -.485, -.83, .415, .042, .045, .041);
  // Blossom and daisy motifs painted on the shells.
  const n = i ? 8 : 5;
  for (let j = 0; j < n; j++) {
    const a = j * pi * 2 / n;
    add(body, 'bud', cream, .15 * Math.sin(a), -.91 + .15 * Math.cos(a),
      .62, i ? .07 : .102, .124, .063, -a);
  }
  add(body, 'oval', i === 1 ? paints[0] : gold, 0, -.94, .686, .103, .103, .07);
  bake(body);

  const paper = group(body, 0, -1.44, 0);
  add(paper, 'post', M.brown, 0, -.33, 0, .025, .66, .025);
  add(paper, 'oval', gold, 0, -.16, 0, .184, .185, .184);
  add(paper, 'box', paint, 0, -.93, 0, .42, .884, .044);
  add(paper, 'box', cream, 0, -.91, 0, .184, .184, .059, pi / 4);
  add(paper, 'box', cream, 0, -1.24, 0, .428, .07, .054);
  add(paper, 'bud', edge, 0, -.571, .018, .049, .05, .04);
  bake(paper);

  return { body, paper };
}

export function makeChimes(scene, anchors) {
  const bells = anchors.map(({ x, z }, i) => {
    const root = group(scene, x, 0, z);
    root.scale.setScalar(.72);
    if (x < 0) root.scale.x *= -1;
    stand(root, paints[i]);
    return charm(group(root, 0, 3.99, 0), i);
  });
  return t => {
    bells.forEach(({ body, paper }, i) => {
      body.rotation.z = .097 * Math.sin(t * 2.4 + i);
      body.rotation.x = -.08 + .056 * Math.sin(t * 2 + i);
      paper.rotation.z = .25 * Math.sin(t * 3.18 + i);
      paper.rotation.y = .33 * Math.sin(t * 2.13 + i);
    });
  };
}
