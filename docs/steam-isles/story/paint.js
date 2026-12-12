// Original painted palette and cocoa outlines, with repeatable brush marks.
export function seed(value) {
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
const random = seed(37);
const PALETTE = {
  skyBg: 0xd8eff6,
  cocoaInk: 0x4a3728,
};

function createPaintedBrushTexture(baseHex, warmTintHex, highlightHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft watercolor / gouache sponge dabs (no harsh wireframe lines!)
  for (let i = 0; i < 85; i++) {
    const x = random() * 256;
    const y = random() * 256;
    const r = 10 + random() * 28;
    ctx.fillStyle = i % 2 === 0 ? warmTintHex : highlightHex;
    ctx.globalAlpha = 0.08 + random() * 0.06;
    // Copy edge dabs across each seam so the lawn tiles without a visible grid.
    for (const dx of [-256,0,256]) for (const dy of [-256,0,256]) {
      if (x+dx+r < 0 || y+dy+r < 0 || x+dx-r > 256 || y+dy-r > 256) continue;
      ctx.beginPath();
      ctx.arc(x+dx, y+dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createToonGradientTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b7d70';
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = '#c9bfb2';
  ctx.fillRect(1, 0, 1, 1);
  ctx.fillStyle = '#f2ece1';
  ctx.fillRect(2, 0, 1, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(3, 0, 1, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

const TOON_GRADIENT = createToonGradientTexture();

const TEXTURES = {
  meadow: createPaintedBrushTexture('#7ec464', '#6ab052', '#98d879'),
  soil: createPaintedBrushTexture('#c88b5b', '#b37648', '#dba172'),
  tankSage: createPaintedBrushTexture('#78a665', '#649152', '#92bf7e'),
  tankCream: createPaintedBrushTexture('#faefd9', '#ebd9b9', '#fffdf7'),
  tankCoral: createPaintedBrushTexture('#e66f55', '#cf5840', '#f78c74'),
  tankYellow: createPaintedBrushTexture('#f4bd47', '#df9f28', '#ffd573'),
  woodWarm: createPaintedBrushTexture('#b87c4c', '#9e6437', '#ce9363'),
  stoneWarm: createPaintedBrushTexture('#e5dccb', '#d1c5b0', '#f5efe4'),
  stoneMoss: createPaintedBrushTexture('#cbbfa9', '#9ab57a', '#dfd6c5'),
  trackCocoa: createPaintedBrushTexture('#594639', '#45352a', '#6e5849'),
};

function makeStorybookMat(mapOrColor, isColor) {
  if (isColor) {
    return new THREE.MeshToonMaterial({
      color: mapOrColor,
      gradientMap: TOON_GRADIENT,
    });
  }
  return new THREE.MeshToonMaterial({
    map: mapOrColor,
    gradientMap: TOON_GRADIENT,
  });
}

const MATERIALS = {
  meadowGrass: makeStorybookMat(TEXTURES.meadow),
  earthCliff: makeStorybookMat(TEXTURES.soil),
  hullSage: makeStorybookMat(TEXTURES.tankSage),
  hullCream: makeStorybookMat(TEXTURES.tankCream),
  accentCoral: makeStorybookMat(TEXTURES.tankCoral),
  accentYellow: makeStorybookMat(TEXTURES.tankYellow),
  woodWarm: makeStorybookMat(TEXTURES.woodWarm),
  stairStone: makeStorybookMat(TEXTURES.stoneWarm),
  stairMoss: makeStorybookMat(TEXTURES.stoneMoss),
  trackShoe: makeStorybookMat(TEXTURES.trackCocoa),
  wheelRubber: makeStorybookMat(0x4d4036, true),
  wheelHub: makeStorybookMat(TEXTURES.tankYellow),
  duckYellow: makeStorybookMat(0xffd438, true),
  duckBeak: makeStorybookMat(0xff772b, true),
  treeFoliage1: makeStorybookMat(0x63ad53, true),
  treeFoliage2: makeStorybookMat(0x82c464, true),
  treeFoliageSakura: makeStorybookMat(0xf7a8b8, true),
  cloudWhite: new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0xfff8ee,
    emissiveIntensity: 0.25,
  }),
  headlightGlow: new THREE.MeshBasicMaterial({ color: 0xfff099 }),
  inkLine: new THREE.LineBasicMaterial({ color: PALETTE.cocoaInk, transparent: true, opacity: 0.36 }),
};

/**
 * Wraps a geometry in a warm storybook MeshToonMaterial with subtle cocoa silhouette creases
 * (using a high 45-degree threshold so rounded shapes stay clean & cute without wireframe clutter).
 */
function createSketchedMesh(geometry, material, edgeThreshold, castShadow, receiveShadow) {
  if (edgeThreshold === undefined) edgeThreshold = 45;
  if (castShadow === undefined) castShadow = true;
  if (receiveShadow === undefined) receiveShadow = true;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  if (edgeThreshold < 90) {
    const edgesGeo = new THREE.EdgesGeometry(geometry, edgeThreshold);
    const line = new THREE.LineSegments(edgesGeo, MATERIALS.inkLine);
    mesh.add(line);
  }
  return mesh;
}

export { MATERIALS, createSketchedMesh, makeStorybookMat, createPaintedBrushTexture };
