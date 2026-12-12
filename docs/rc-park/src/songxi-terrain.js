import { sampleSongxi } from './songxi-relief.js';
import { songxiFinish } from './songxi-paint.js';
export { SONGXI, SONGXI_PATHS, SONGXI_ZONES, songxiRoadDistance } from './songxi-trails.js';
export { songxiSurfaceAt } from './songxi-relief.js';

// Half-metre background grid, refined in local rectangles. Only their immediate
// neighbours need fans to stitch the fine edges into the coarse collision mesh.
const cols = 192, rows = 144;
const patches = [
  [-21.5,-19,13.5,16.5,5], // optional jump
  [-18.5,-10.5,11,17.5,8], // rollers, table
  [-5,12,5,18,4],         // pit
  [25,33,15,17,8],        // creek
  [22,24,-11,-6,10],      // roots
  [-33,-25,-21.5,-19.5,4] // loading platform
];
let cached;
export function songxiGeometry() {
  if (cached) return cached;
  const pos = [], uv = [], indices = [], vertices = new Map();
  const offsets = new Uint32Array(cols * rows + 1);
  const divisions = new Uint8Array(cols*rows).fill(1);
  for (const [west,east,north,south,n] of patches) {
    for (let r = 2*north + rows/2; r < 2*south + rows/2; r++) {
      divisions.fill(n, r*cols + 2*west + cols/2, r*cols + 2*east + cols/2);
    }
  }
  function vertex(c,r) {
    // All subdivision denominators divide 40. Adjacent cells reuse one index.
    const key = Math.round(c*40) + Math.round(r*40) * (40*cols+1);
    if (vertices.has(key)) return vertices.get(key);
    const x = Math.fround(c/2-48), z = Math.fround(r/2-36);
    const i = pos.length/3;
    vertices.set(key,i);
    pos.push(x, sampleSongxi(x,z), z);
    uv.push(c/cols,r/rows);
    return i;
  }
  const adjacent = [-1,cols,1,-cols];
  const corners = [[0,0],[0,1],[1,1],[1,0]];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cell = r*cols + c, n = divisions[cell];
    offsets[cell] = indices.length;
    if (n === 1 && adjacent.some(d => divisions[cell+d] > 1)) {
      const rim = [];
      for (let side = 0; side < 4; side++) {
        const count = divisions[cell+adjacent[side]] || 1;
        const [x,z] = corners[side], [u,v] = corners[(side+1)%4];
        for (let j = 0; j < count; j++) rim.push(vertex(c+x+(u-x)*j/count,r+z+(v-z)*j/count));
      }
      const center = vertex(c+0.5,r+0.5);
      for (let j = 0; j < rim.length; j++) indices.push(center,rim[j],rim[(j+1)%rim.length]);
    } else {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = vertex(c+i/n,r+j/n), b = vertex(c+i/n,r+(j+1)/n);
        const d = vertex(c+(i+1)/n,r+j/n), e = vertex(c+(i+1)/n,r+(j+1)/n);
        indices.push(a,b,e,a,e,d);
      }
    }
  }
  offsets[cols*rows] = indices.length;
  cached = {positions:new Float32Array(pos), uv:new Float32Array(uv), indices, offsets};
  return cached;
}

// Interpolate the exact triangles the renderer and Bullet share. This also
// handles the transition fans; re-evaluating a smooth height function would not.
export function songxiHeightAt(x,z) {
  const {positions:p,indices:q,offsets} = songxiGeometry();
  x = Math.max(-48,Math.min(x,48));
  z = Math.max(-36,Math.min(z,36));
  const c = Math.min(cols-1,Math.floor(x*2+96)), r = Math.min(rows-1,Math.floor(z*2+72));
  const cell = r*cols+c;
  for (let i = offsets[cell]; i < offsets[cell+1]; i += 3) {
    const a = q[i]*3, b = q[i+1]*3, d = q[i+2]*3;
    const u = p[b]-p[a], v = p[b+2]-p[a+2], w = p[d]-p[a], t = p[d+2]-p[a+2];
    const dx = x-p[a], dz = z-p[a+2], det = u*t-v*w;
    const f = (dx*t-dz*w)/det, g = (u*dz-v*dx)/det;
    if (f >= -1e-7 && g >= -1e-7 && f+g <= 1.0000001) return p[a+1]*(1-f-g)+p[b+1]*f+p[d+1]*g;
  }
  throw new RangeError('No Songxi triangle at ' + [x,z]);
}

export function createSongxiTerrain(pc, app, parent, {collisions=true}={}) {
  const {positions, indices, uv} = songxiGeometry();
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions, indices));
  mesh.setUvs(0,uv);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const ground = new pc.Entity('Songxi driveable terrain',app);
  ground.addComponent('render', { meshInstances:[new pc.MeshInstance(mesh, songxiFinish(pc,app))], castShadows:false });
  parent.addChild(ground);
  if (collisions) {
    ground.addComponent('collision',{type:'mesh',render:{meshes:[mesh]}});
    ground.addComponent('rigidbody',{type:pc.BODYTYPE_STATIC,friction:0.86,restitution:0.02});
  }
  addPerimeter(pc,app,parent,collisions);
  return ground;
}

// The visible rails run along the same planes as the four perimeter blockers.
function addPerimeter(pc,app,parent,collisions) {
  const positions = [], indices = [];
  const span = (x,z,u,v,from,to) => {
    const i = positions.length/3;
    const a = songxiHeightAt(x,z), b = songxiHeightAt(u,v);
    positions.push(x,a+from,z, x,a+to,z, u,b+to,v, u,b+from,v);
    indices.push(i,i+1,i+2, i,i+2,i+3);
  };
  for (const [x,z,dx,dz,len] of [[-48,-36,1,0,96],[-48,36,1,0,96],[-48,-36,0,1,72],[48,-36,0,1,72]]) {
    for (let i = 0; i < len; i++) {
      const a = x + i*dx, b = z + i*dz;
      span(a,b,a+dx,b+dz,0.10,0.18);
      span(a,b,a+dx,b+dz,0.30,0.38);
      span(a,b,a+dx*0.09,b+dz*0.09,-0.04,0.47);
    }
    if (!collisions) continue;
    const wall = new pc.Entity('Songxi perimeter fence',app);
    wall.tags.add('hard-obstacle');
    wall.setPosition(dx ? 0 : x,2,dz ? 0 : z);
    parent.addChild(wall);
    wall.addComponent('collision',{type:'box',halfExtents:new pc.Vec3(dx ? 48 : 0.04,5,dz ? 36 : 0.04)});
    wall.addComponent('rigidbody',{type:pc.BODYTYPE_STATIC,friction:0.62,restitution:0.02});
  }
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions,indices));
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString('#875437');
  mat.cull = pc.CULLFACE_NONE;
  mat.update();
  const fence = new pc.Entity('Timber perimeter rails',app);
  fence.addComponent('render',{meshInstances:[new pc.MeshInstance(mesh,mat)],castShadows:false});
  parent.addChild(fence);
}
