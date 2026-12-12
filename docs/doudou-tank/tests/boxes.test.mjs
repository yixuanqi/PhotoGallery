import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../assets/three.min.js';
import { box, gap, hides, penetration } from './boxes.mjs';

function block(w, h, d, x = 0, y = 0, z = 0, tilt = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  mesh.position.set(x, y, z);
  mesh.rotation.z = tilt;
  mesh.updateMatrixWorld(true);
  return box(mesh).update();
}
const close = (value, expected) =>
  assert.ok(Math.abs(value - expected) < 1e-6, value + ' vs ' + expected);

test('thin boards distinguish touching, penetration and hover', () => {
  const floor = block(5, 0.2, 1, 0, -0.1);
  for (const offset of [-0.012, 0, 0.06]) {
    const link = block(0.2, 0.04, 0.48, 0, 0.02 + offset);
    close(penetration(link, floor), Math.max(0, -offset));
    close(gap(link, floor), offset);
  }
  const outside = block(0.2, 0.04, 0.48, 3, 0);
  assert.equal(gap(outside, floor), Infinity);
  assert.equal(penetration(outside, floor), 0);
});

test('overlapping world bounds need not imply a collision on a tilted board', () => {
  const under = block(4, 0.2, 1, 0, 0, 0, Math.PI / 4);
  const above = block(4, 0.2, 1, 0, 0.4, 0, Math.PI / 4);
  assert.ok(above.ext.y + under.ext.y > 0.4);
  assert.equal(penetration(under, above), 0);
  close(penetration(under, block(4, 0.2, 1, 0, 0.1, 0, Math.PI / 4)), 0.2 - 0.1 / Math.sqrt(2));
});

test('a foreground plank can hide a wheel without hitting it', () => {
  const eye = new THREE.Vector3(0, 0, 8);
  const hub = block(0.4, 0.4, 0.4, 0, 0, 0);
  const plank = block(1, 0.2, 0.4, 0, 0, 2);
  assert.equal(penetration(hub, plank), 0);
  assert.equal(hides(eye, hub.center, plank), true);
  assert.equal(hides(eye, hub.center, block(1, 0.2, 0.4, 0, 0, -2)), false);
  assert.equal(hides(eye, hub.center, block(1, 0.2, 0.4, 0, 1, 2)), false);
});

test('moving one instanced plank into a tread is detected after parent transforms', () => {
  const group = new THREE.Group();
  group.position.set(3, 2, 0);
  const planks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.2, 1),
    new THREE.MeshBasicMaterial(),
    2
  );
  group.add(planks);
  group.updateMatrixWorld(true);
  const link = block(0.2, 0.04, 0.48, 3, 2.12, 0);
  const board = box(planks, 1);
  planks.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, -0.1, 0));
  assert.equal(penetration(link, board.update()), 0);
  planks.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0.03, 0));
  close(penetration(link, board.update()), 0.03);
});
