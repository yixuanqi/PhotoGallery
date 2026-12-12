import { buildSongxiArt } from './songxi-art.js';
import { songxiHeightAt, songxiRoadDistance, SONGXI_PATHS } from './songxi-terrain.js';
import { createChaseFades } from './rally/chase-fades.js';

// All labels in one atlas. Use separate UVs for each face so that arrows and
// lettering stay legible from either direction around the loop.
function signFaces(pc, app, labels) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const positions = [], uv = [], indices = [], parts = [];
  function paint({ id, text, arrow }, reverse) {
    ctx.fillStyle = '#f8e9be';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = id === 'D' || id === 'C' ? '#93492c' : '#164e46';
    ctx.fillRect(6, 6, 500, 116);
    ctx.fillStyle = '#fff0bd';
    ctx.fillRect(16, 16, 96, 96);
    ctx.font = 'bold 74px sans-serif';
    ctx.fillStyle = '#253e38';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(id, 64, 69);
    ctx.fillStyle = '#fff3c9';
    ctx.font = 'bold 68px "Microsoft YaHei", sans-serif';
    ctx.fillText(text, arrow ? 263 : 307, 69, arrow ? 264 : 356);
    if (!arrow) return;
    ctx.translate(448, 64);
    ctx.scale(reverse ? -arrow : arrow, 1);
    ctx.strokeStyle = '#ffe29a';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(-35, 0);
    ctx.lineTo(35, 0);
    ctx.moveTo(0, -32);
    ctx.lineTo(35, 0);
    ctx.lineTo(0, 32);
    ctx.stroke();
  }
  for (const [i, label] of labels.entries()) {
    const start = indices.length;
    const { x, y, z, yaw } = label;
    for (let side = 0; side < 2; side++) {
      const index = 2 * i + side;
      const col = index % 4, row = Math.floor(index / 4);
      ctx.save();
      ctx.translate(col * 512, row * 128);
      paint(label, side);
      ctx.restore();
      const s = Math.sin(yaw + Math.PI * side), c = Math.cos(yaw + Math.PI * side);
      const a = positions.length / 3;
      for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const along = (dx - .5) * 1.116;
        positions.push(x + c * along + s * .068, y + (dy - .5) * .28, z - s * along + c * .068);
        uv.push((col + .01 + .98 * dx) / 4, (row + .99 - .98 * dy) / 8);
      }
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    parts.push({ id:label.part, kind:'sign', start, end:indices.length });
  }
  const texture = new pc.Texture(app.graphicsDevice, {
    name: 'Songxi trail guide atlas', mipmaps: true, anisotropy: 8, flipY: false,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE
  });
  texture.setSource(canvas);
  const material = new pc.StandardMaterial();
  material.diffuseMap = texture;
  material.diffuse.set(.63,.63,.63);
  material.emissiveMap = texture;
  material.emissive.set(1, 1, 1);
  material.emissiveIntensity = .64;
  material.gloss = .04;
  material.update();
  return { name: 'Songxi trail guides', positions, uv, indices, parts, material, shadows: false };
}

// Static world-space triangles for resolving ambiguous tread/stone edge contacts.
// Include neighbours across cell boundaries, even when two rocks touch.
function treadMesh(positions, indices, rocks) {
  const bins = new Map();
  const key = (x,z) => Math.floor(x) + ',' + Math.floor(z);
  for (const rock of rocks) {
    const margin = 1.2 * rock.radius + .15;
    for (let i = Math.floor(rock.x-margin); i <= rock.x+margin; i++) {
      for (let j = Math.floor(rock.z-margin); j <= rock.z+margin; j++) {
        const id = key(i,j);
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(rock);
      }
    }
  }
  return { positions, indices, near: (x,z) => bins.get(key(x,z)) ?? [] };
}

export function createSongxiScenery(pc, app, parent, { collisions = true, directionSigns = true, chase = false } = {}) {
  const { batches, labels, rocks } = buildSongxiArt(songxiHeightAt, songxiRoadDistance, SONGXI_PATHS, { directionSigns });
  const finish = new pc.StandardMaterial();
  finish.diffuse.set(1, 1, 1);
  finish.diffuseVertexColor = true;
  finish.gloss = .025;
  finish.update();
  let rockEntity;
  const fades = chase ? createChaseFades(pc, app) : null;
  batches.push(signFaces(pc, app, labels));
  for (const batch of batches) {
    const { positions, colors, indices, uv, material = finish, name, shadows, solid } = batch;
    const normals = pc.calculateNormals(positions, indices);
    function bake() {
      const mesh = new pc.Mesh(app.graphicsDevice);
      mesh.setPositions(positions);
      mesh.setNormals(normals);
      if (colors) mesh.setColors32(new Uint8Array(colors));
      if (uv) mesh.setUvs(0, uv);
      mesh.setIndices(indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      return mesh;
    }
    const mesh = bake();
    const entity = new pc.Entity(name, app);
    parent.addChild(entity);
    entity.addComponent('render', {
      meshInstances: [new pc.MeshInstance(mesh, material, entity)], castShadows: shadows
    });
    const local = fades && batch.parts?.length;
    if (local) fades.add(batch, mesh, entity, material);
    if (collisions && solid) {
      if (batch.surface) {
        entity.tags.add('tread-rock');
        entity.treadSurface = batch.surface;
        rockEntity = entity;
        entity.treadMesh = treadMesh(positions, indices, rocks);
      } else entity.tags.add('hard-obstacle');
      // No local opacity change may ever modify the mesh used by Ammo.
      entity.addComponent('collision', { type: 'mesh', render: { meshes: [local ? bake() : mesh] } });
      entity.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: .74, restitution: .02 });
    }
  }
  return { rocks, rockEntity, fades };
}
