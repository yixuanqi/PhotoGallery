import { buildParkMeadow, parkMeadowHeight, parkRandom } from './park-landscape.js';

export async function buildParkScenery(pc, app, { parent, ...field }) {
  buildParkMeadow(pc, app, field, parent);
  const assetNames = ['tree_oak', 'tree_pine', 'bush', 'bench', 'rock_medium'];
  const sources = await Promise.all(assetNames.map(name => new Promise((resolve, reject) => {
    app.assets.loadFromUrl(new URL(`../assets/park/${name}.glb`, import.meta.url).href, 'container', (error, asset) => {
      if (error) reject(new Error(error));
      else resolve([name, asset.resource]);
    });
  })));
  const models = Object.fromEntries(sources);
  const colors = new Map();
  function material(hex) {
    if (colors.has(hex)) return colors.get(hex);
    const mat = new pc.StandardMaterial();
    mat.diffuse = new pc.Color().fromString(hex);
    mat.gloss = 0.01;
    mat.update();
    colors.set(hex, mat);
    return mat;
  }
  function instance(model, name, position, scale, heading, tint = {}, foliageOnly = false, shadows = true) {
    const entity = models[model].instantiateRenderEntity();
    entity.name = name;
    entity.setPosition(...position);
    entity.setLocalScale(...scale);
    entity.setEulerAngles(0, heading, 0);
    for (const render of entity.findComponents('render')) {
      render.castShadows = shadows;
      for (const mesh of render.meshInstances) {
        if (foliageOnly && mesh.material.name !== 'leafsGreen') mesh.visible = false;
        if (tint[mesh.material.name]) mesh.material = material(tint[mesh.material.name]);
      }
    }
    parent.addChild(entity);
  }
  function box(name, position, scale, hex, castShadows = false) {
    const entity = new pc.Entity(name, app);
    entity.setPosition(...position);
    entity.setLocalScale(...scale);
    entity.addComponent('render', { type: 'box', material: material(hex), castShadows });
    parent.addChild(entity);
  }
  const random = parkRandom(34985);
  const meadowHeight = (x, z) => parkMeadowHeight(field, x, z);
  const broadleaf = ['#889454', '#748351', '#9ca365', '#7b8d5b', '#a49961'];
  const evergreens = ['#556f58', '#607c5b', '#6b825a', '#667a52'];
  const shrub = ['#687b4e', '#889458', '#ac9e65', '#597556'];
  const deciduousGrove = [[-10.8, 5.3, 3.6], [-13.9, 4.1, 4.6], [-12.3, -0.2, 3.3], [-13.7, 11.7, 3.45],
    [-9.7, 12.4, 4.8], [-6.4, 13.8, 3.9], [-1.9, 14.8, 3.2], [3.7, 13.2, 3.6], [7.7, 13.8, 3.15]];
  const evergreenBank = [[10.9, 11.4, 2.8], [13.4, 12.9, 4.2], [15.2, 11.7, 3.3], [16.1, 15.2, 4.9],
    [12.3, 16.8, 3.65], [17.5, 17.4, 3.8], [11.6, 5, 3.1], [14.3, 3.3, 3.8], [12.5, -4.1, 2.85]];

  function tree(x, z, height, palette, index, model, site, nearby = true) {
    const y = meadowHeight(x, z);
    const spread = model === 'tree_pine' ? 0.82 : 1.1;
    const color = palette[index % palette.length];
    instance(model, site, [x, y, z], [height * spread, height, height * spread * 0.91], random() * 360,
      { leafsGreen: color, leafsDark: palette[(index + 1) % palette.length], woodBark: '#827057' }, false, nearby);
    if (model !== 'tree_oak' || !nearby) return;
    for (let lobe = 0; lobe < 3; lobe++) {
      const angle = lobe * Math.PI * 2 / 3 + random() * 0.43;
      const size = height * (0.56 + random() * 0.13);
      const radius = height * (0.17 + random() * 0.05);
      instance(model, 'Broadleaf crown', [x + Math.cos(angle) * radius, y + height * 0.86 - size,
        z + Math.sin(angle) * radius], [size * 1.17, size, size * 1.12], random() * 360,
      { leafsGreen: color }, true);
    }
  }

  deciduousGrove.forEach(([x, z, height], index) => tree(x, z, height, broadleaf, index, 'tree_oak', 'Broadleaf grove'));
  evergreenBank.forEach(([x, z, height], index) => tree(x, z, height, evergreens, index, 'tree_pine', 'Evergreen bank'));
  for (const [centerX, centerZ, count] of [[-28, 1, 14], [-20, 21, 14], [2, 24, 13], [26, 24, 15],
    [25, 0, 9], [17, -17, 10], [-20, -18, 8]]) {
    for (let index = 0; index < count; index++) {
      const x = centerX + (random() - 0.5) * 12;
      const z = centerZ + (random() - 0.5) * 8;
      const pine = index % 3 === 0;
      tree(x, z, 1.9 + random() * 3.25, pine ? evergreens : broadleaf, index,
        pine ? 'tree_pine' : 'tree_oak', 'Meadow tree group', false);
    }
  }
  for (const [x, z, angle] of [[-5.6, 9.44, 180], [5.5, 9.43, 172]]) {
    instance('bench', 'Gravel lookout bench', [x, meadowHeight(x, z), z], [2.6, 2.6, 2.6], angle, { Wood: '#95795b' });
  }
  for (const [centerX, centerZ, count, scale] of [[-11.4, 5, 7, 1], [-9.8, 11.7, 8, 0.9], [11.9, 11.1, 9, 1.05],
    [13.5, 3, 6, 1.2], [-8.9, -9.5, 5, 0.72], [8.8, -9.6, 7, 0.8]]) {
    for (let index = 0; index < count; index++) {
      const x = centerX + (random() - 0.5) * 2.6;
      const z = centerZ + (random() - 0.5) * 2.1;
      const height = scale * (0.24 + random() * 0.40);
      instance('bush', 'Mixed planted border', [x, meadowHeight(x, z), z], [height * 1.53, height, height * 1.08], random() * 360,
        { Leaves_TwistedTree: shrub[index % shrub.length] }, false, false);
    }
  }
  for (const [x, z, size] of [[-11.3, 6.35, 0.54], [-10.5, 5.61, 0.37], [-9.8, 12.5, 0.45], [11.3, 12.2, 0.31],
    [12, 13.1, 0.51], [12.7, 3.5, 0.59], [12, 3.0, 0.38]]) {
    instance('rock_medium', 'Stone in planting bed', [x, meadowHeight(x, z), z], [size * 1.4, size, size * 0.94], random() * 360,
      { dirt: '#a39b88', grass: '#7f8a5a' });
  }
  for (const [baseX, count] of [[-32, 3], [22, 2]]) {
    for (let index = 0; index < count; index++) {
      const x = baseX + index * 5.6 + random();
      const z = 35 + random() * 4;
      const ground = meadowHeight(x, z);
      const height = 4.4 + random() * 2.4;
      const width = 3.8 + random() * 1.25;
      box('Apartment facade', [x, ground + height / 2, z], [width, height, 2.8], ['#c5b29b', '#bcab99', '#d1b99f'][index % 3]);
      box('Apartment roof', [x, ground + height + 0.13, z], [width + 0.25, 0.28, 2.96], '#a58d7f');
      for (let level = 1; level <= Math.floor(height - 0.45); level++) {
        for (const column of [-1, 0, 1]) {
          box('Facade window', [x + column * width * 0.27, ground + level, z - 1.405], [0.55, 0.42, 0.025], '#8c9aa0');
        }
      }
    }
  }

  const cloud = material('#f8eece');
  cloud.useLighting = false;
  cloud.emissive = new pc.Color(0.91, 0.86, 0.77);
  cloud.update();
  const cloudMesh = pc.Mesh.fromGeometry(app.graphicsDevice, new pc.SphereGeometry({ latitudeBands: 6, longitudeBands: 8 }));
  for (const [x, y, z, scale] of [[-11, 10.2, 37, 1.1], [10.1, 10.9, 47, 1.6], [22, 9, 49, 1.3]]) {
    for (const [offset, elevation, spread, height] of [[-1.3, 0, 2, 0.46], [0, 0.13, 2.7, 0.82], [1.3, 0.01, 1.8, 0.47]]) {
      const puff = new pc.Entity('Distant cloud', app);
      puff.setPosition(x + offset * scale, y + elevation * scale, z);
      puff.setLocalScale(spread * scale, height * scale, 0.72 * scale);
      puff.addComponent('render', { meshInstances: [new pc.MeshInstance(cloudMesh, cloud)], castShadows: false });
      parent.addChild(puff);
    }
  }
}
