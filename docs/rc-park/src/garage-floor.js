const halfWidth = 2.6;
const floorShader = /* glsl */ `
uniform sampler2D uOutdoorPaving;
uniform sampler2D uOutdoorTint;
uniform sampler2D uWorkshopPaving;
uniform vec3 uOutdoorU;
uniform vec3 uOutdoorV;
uniform vec4 uTintUV;
uniform vec2 uDeckCenter;
uniform vec2 uDeckHeading;
uniform float uDeckScale;
uniform float uFloorFinish;

void getAlbedo() {
    vec2 spot = vPositionW.xz;
    vec3 world = vec3(spot, 1.0);
    vec2 course = vec2(dot(world, uOutdoorU), dot(world, uOutdoorV));
    vec2 delta = (spot - uDeckCenter) / uDeckScale;
    vec2 deck = vec2(dot(delta, uDeckHeading), dot(delta, vec2(-uDeckHeading.y, uDeckHeading.x)));
    vec2 tile = deck / 5.2 + 0.5;
    vec3 tint = texture2D(uOutdoorTint, spot * uTintUV.xy + uTintUV.zw).rgb;
    vec3 outdoor = decodeGamma(texture2D(uOutdoorPaving, course)) * tint;
    vec3 studio = decodeGamma(texture2D(uWorkshopPaving, tile));
    float wave = uFloorFinish * 1.72 - 0.24;
    float distanceFromPad = length(deck / 3.50) + 0.045 * sin(deck.x * 7.0 + deck.y * 5.0);
    float reveal = 1.0 - smoothstep(wave - 0.20, wave + 0.20, distanceFromPad);
    float liftedEdge = uFloorFinish * (1.0 - uFloorFinish) * 4.0 * (4.0 * reveal * (1.0 - reveal));
    dAlbedo = mix(outdoor, studio, reveal) + liftedEdge * vec3(0.033, 0.028, 0.019);
}`;

function floorMesh(pc, device) {
  const outline = [];
  const radius = 0.24;
  for (let corner = 0; corner < 4; corner++) {
    const cx = corner === 0 || corner === 3 ? halfWidth - radius : -halfWidth + radius;
    const cz = corner < 2 ? halfWidth - radius : -halfWidth + radius;
    for (let part = 0; part <= 5; part++) {
      const angle = (corner + part / 5) * Math.PI / 2;
      outline.push([cx + radius * Math.cos(angle), cz + radius * Math.sin(angle)]);
    }
  }
  const positions = [0, 0, 0];
  for (const y of [0, -0.024, -0.11]) {
    const inset = y === 0 ? 0.985 : 1;
    for (const [x, z] of outline) positions.push(x * inset, y, z * inset);
  }
  const indices = [];
  const count = outline.length;
  for (let index = 0; index < count; index++) {
    const a = index + 1;
    const b = (index + 1) % count + 1;
    indices.push(0, b, a);
    for (let band = 0; band < 2; band++) {
      const topA = a + band * count;
      const topB = b + band * count;
      indices.push(topA, topB, topA + count, topB, topB + count, topA + count);
    }
  }
  const mesh = new pc.Mesh(device);
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions, indices));
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

function workshopPaving(pc, device) {
  const canvas = document.createElement('canvas');
  const side = canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const at = value => (value / (2 * halfWidth) + 0.5) * side;
  const span = meters => meters * side / (2 * halfWidth);
  ctx.fillStyle = '#626f6b';
  ctx.fillRect(0, 0, side, side);
  ctx.fillStyle = '#859080';
  ctx.fillRect(at(-0.54), at(-0.58), span(1.08), span(1.16));
  ctx.strokeStyle = '#53615d';
  ctx.lineWidth = 1.1;
  for (const position of [-1.79, -0.79, 0.79, 1.79]) {
    ctx.beginPath();
    ctx.moveTo(0, at(position));
    ctx.lineTo(side, at(position));
    ctx.stroke();
  }
  let seed = 1913;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let mark = 0; mark < 5300; mark++) {
    ctx.fillStyle = mark % 3 ? '#c4c6ae18' : '#303e371c';
    ctx.fillRect(random() * side, random() * side, 0.6 + random() * 2.7, 0.5 + random() * 1.2);
  }
  for (const sign of [-1, 1]) {
    ctx.fillStyle = '#d0a26b';
    ctx.fillRect(at(sign * 0.50 - 0.012), at(-0.56), span(0.024), span(1.12));
    ctx.fillStyle = '#adb39d';
    for (let index = 0; index < 8; index++) {
      ctx.fillRect(at(sign * 0.448 - 0.0285), at(-0.49 + index * 0.14), span(0.057), span(0.009));
    }
  }
  const texture = new pc.Texture(device, { name: 'Inspection bay brushed concrete', mipmaps: true, anisotropy: 8,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
  texture.setSource(canvas);
  return texture;
}

function createTintTexture(pc, device, width, height, pixels, name) {
  const texture = new pc.Texture(device, { name, width, height, mipmaps: false,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
  texture.lock().set(pixels);
  texture.unlock();
  return texture;
}

// Off-road rendering multiplies its ground-grain texture by the actual grid vertex colors.
// Reconstruct the same color field on the lift using the regular terrain grid as a texture.
function pavingTint(pc, mesh, material, positions, origin, matrix) {
  if (!material.diffuseVertexColor) return null;
  const count = positions.length / 3;
  let width = 1;
  while (width < count && positions[width * 3 + 2] === positions[2]) width++;
  const height = count / width;
  if (width < 2 || height < 2 || !Number.isInteger(height)) return null;
  const end = matrix.transformPoint(new pc.Vec3(...positions.slice(-3)));
  if (end.x <= origin.x || end.z <= origin.z) return null;
  const pixels = new Uint8Array(count * 4);
  if (mesh.getColors(pixels) !== count) return null;
  const u = (width - 1) / (width * (end.x - origin.x));
  const v = (height - 1) / (height * (end.z - origin.z));
  return { texture: createTintTexture(pc, mesh.device, width, height, pixels, 'Outdoor terrain vertex paint'),
    uv: [u, v, 0.5 / width - origin.x * u, 0.5 / height - origin.z * v] };
}

// Use the road's current diffuse texture and infer its planar UVs from the rendered mesh.
export function createPavingLookup(pc) {
  const stored = new WeakMap();
  return function getPaving(entity) {
    if (!entity) return null;
    if (stored.has(entity)) return stored.get(entity);
    const { mesh, material } = entity.render.meshInstances[0];
    if (!material.diffuseMap) return null;
    const positions = [];
    const uvs = [];
    mesh.getPositions(positions);
    mesh.getUvs(0, uvs);
    const [origin, a, b] = [new pc.Vec3(), new pc.Vec3(), new pc.Vec3()];
    const matrix = entity.getWorldTransform();
    matrix.transformPoint(origin.set(...positions.slice(0, 3)), origin);
    let next = 0;
    for (let index = 3; index < positions.length; index += 3) {
      matrix.transformPoint(a.set(positions[index], positions[index + 1], positions[index + 2]), a);
      a.sub(origin);
      if (Math.hypot(a.x, a.z) > 1e-6) { next = index / 3; break; }
    }
    for (let index = 3; next && index < positions.length; index += 3) {
      matrix.transformPoint(b.set(positions[index], positions[index + 1], positions[index + 2]), b);
      b.sub(origin);
      const det = a.x * b.z - a.z * b.x;
      if (Math.abs(det) < 1e-6) continue;
      function coefficients(channel) {
        const da = uvs[2 * next + channel] - uvs[channel];
        const db = uvs[2 * (index / 3) + channel] - uvs[channel];
        const x = (da * b.z - db * a.z) / det;
        const z = (a.x * db - b.x * da) / det;
        return [x, z, uvs[channel] - x * origin.x - z * origin.z];
      }
      const paving = { texture: material.diffuseMap, u: coefficients(0), v: coefficients(1),
        tint: pavingTint(pc, mesh, material, positions, origin, matrix) };
      stored.set(entity, paving);
      return paving;
    }
    return null;
  };
}

export function createGarageFloor(pc, app, deck) {
  const device = app.graphicsDevice;
  const coating = workshopPaving(pc, device);
  const white = createTintTexture(pc, device, 1, 1, [255, 255, 255, 255], 'Unpainted paving');
  const material = new pc.StandardMaterial();
  material.gloss = 0.10;
  material.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set('diffusePS', floorShader);
  material.update();
  const floor = new pc.Entity('Workshop floor', app);
  const instance = new pc.MeshInstance(floorMesh(pc, device), material);
  floor.addComponent('render', { meshInstances: [instance], castShadows: false });
  deck.addChild(floor);
  instance.setParameter('uWorkshopPaving', coating);
  let finish = 0;
  let scale = 1;
  let source = '';

  return {
    place(x, z, angle, paving) {
      const heading = angle * Math.PI / 180;
      instance.setParameter('uDeckCenter', [x, z]);
      instance.setParameter('uDeckHeading', [Math.cos(heading), -Math.sin(heading)]);
      instance.setParameter('uOutdoorPaving', paving?.texture ?? coating);
      instance.setParameter('uOutdoorU', paving?.u ?? [1 / 5.2, 0, 0.5 - x / 5.2]);
      instance.setParameter('uOutdoorV', paving?.v ?? [0, 1 / 5.2, 0.5 - z / 5.2]);
      instance.setParameter('uOutdoorTint', paving?.tint?.texture ?? white);
      instance.setParameter('uTintUV', paving?.tint?.uv ?? [0, 0, 0.5, 0.5]);
      source = paving?.texture.name ?? coating.name;
    },
    present(nextFinish, nextScale) {
      finish = nextFinish;
      scale = nextScale;
      floor.setLocalScale(scale, 1, scale);
      instance.setParameter('uFloorFinish', finish);
      instance.setParameter('uDeckScale', scale);
    },
    getState() { return { finish, scale, source }; }
  };
}
