import { MATERIALS, createSketchedMesh } from './paint.js';
export function windmill(scene, x, topY, z) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Solid Stone & Grass Terraced Hill Foundation all the way down to y = 0 (Fixes floating windmill in Fig 1!)
  const lowerHillGeo = new THREE.CylinderGeometry(2.35, 2.85, topY * 0.62, 16);
  const lowerHill = createSketchedMesh(lowerHillGeo, MATERIALS.earthCliff, 55);
  lowerHill.position.y = topY * 0.62 * 0.5;
  group.add(lowerHill);

  const upperStoneGeo = new THREE.CylinderGeometry(1.95, 2.25, topY * 0.42, 16);
  const upperStone = createSketchedMesh(upperStoneGeo, MATERIALS.stairStone, 55);
  upperStone.position.y = topY - topY * 0.42 * 0.5;
  group.add(upperStone);

  const grassCapGeo = new THREE.CylinderGeometry(2.02, 2.02, 0.14, 16);
  const grassCap = createSketchedMesh(grassCapGeo, MATERIALS.meadowGrass, 55);
  grassCap.position.y = topY + 0.02;
  group.add(grassCap);

  // Cute tapered tower embedded slightly (-0.08m) into the stone terrace so zero gap is ever visible
  const towerHeight = 3.68;
  const tower = createSketchedMesh(
    new THREE.CylinderGeometry(0.95, 1.38, towerHeight, 12),
    MATERIALS.hullCream,
    60
  );
  tower.position.y = topY + towerHeight * 0.5 - 0.08;
  group.add(tower);

  // Wooden doorway on the windmill tower
  const door = createSketchedMesh(new THREE.BoxGeometry(0.52, 0.85, 0.12), MATERIALS.woodWarm, 45);
  door.position.set(0, topY + 0.42, 1.32);
  group.add(door);

  // Conical roof
  const roof = createSketchedMesh(new THREE.ConeGeometry(1.25, 1.28, 12), MATERIALS.accentCoral, 60);
  roof.position.y = topY + towerHeight + 0.48;
  group.add(roof);

  // Spinning wooden sails
  const bladesGroup = new THREE.Group();
  bladesGroup.position.set(0, topY + 3.05, 1.08);
  const hub = createSketchedMesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.35, 10).rotateX(Math.PI / 2),
    MATERIALS.woodWarm,
    60
  );
  bladesGroup.add(hub);

  for (let i = 0; i < 4; i++) {
    const armWrap = new THREE.Group();
    armWrap.rotation.z = (i * Math.PI) / 2;
    const spar = createSketchedMesh(new THREE.BoxGeometry(0.1, 2.3, 0.08), MATERIALS.woodWarm, 45);
    spar.position.y = 1.15;
    armWrap.add(spar);

    const sail = createSketchedMesh(new THREE.BoxGeometry(0.46, 1.75, 0.03), MATERIALS.hullCream, 45);
    sail.position.set(0.24, 1.32, 0.03);
    armWrap.add(sail);
    bladesGroup.add(armWrap);
  }
  group.add(bladesGroup);
  scene.add(group);
  return bladesGroup;
}
