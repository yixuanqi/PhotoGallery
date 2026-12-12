// One vertex-painted buffer per moving part. Model dimensions are hundredths
// of a car length, converted once at the root. No textures or DOM required.
export const PI = Math.PI;
export const TAU = 2 * PI;
export const sides = [-1, 1];
export const brass = 0xc37b34, gold = 0xfabe5a, ivory = 0xffe8b1;
export const ink = 0x192633, iron = 0x394350, bronze = 0x744325;
export const jade = 0x117772, sea = 0x27a79a, deep = 0x144451;
export const scarlet = 0xd8392c, ember = 0xff7031, glow = 0x55fdef;

const molds = new Map();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const axisRotation = {
  y: new THREE.Quaternion(),
  z: new THREE.Quaternion().setFromAxisAngle(X, PI/2),
  x: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -PI/2)
};
const cube = new THREE.BoxGeometry();

class Foundry {
  positions = [];
  normals = [];
  colors = [];
  indices = [];

  add(c, shape, at, size = [1, 1, 1], turn = axisRotation.y) {
    const rotation = Array.isArray(turn) ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)) : turn;
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), rotation, new THREE.Vector3(...size));
    const inverse = new THREE.Matrix3().getNormalMatrix(matrix);
    const offset = this.positions.length / 3;
    const { position, normal } = shape.attributes;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), paint = new THREE.Color(c);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyNormalMatrix(inverse);
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(n.x, n.y, n.z);
      // Local edge shade and subtle repeatable daubs from position, not camera.
      const tint = .96 + .05 * n.y + .025 * Math.sin(p.x*.7 + p.z*.82 + p.y*.19);
      this.colors.push(paint.r*tint, paint.g*tint, paint.b*tint);
    }
    if (shape.index) {
      for (const i of shape.index.array) this.indices.push(i + offset);
    } else {
      for (let i = 0; i < position.count; i++) this.indices.push(i + offset);
    }
  }

  box(c,x,y,z,w,h,d,turn) {
    this.add(c, cube, [x,y,z], [w,h,d], turn);
  }

  drum(c,x,y,z,r,h,top=r,segments=16,axis='y') {
    const shape = new THREE.CylinderGeometry(top,r,h,segments);
    this.add(c, shape, [x,y,z], undefined, axisRotation[axis]);
  }

  bulb(c,x,y,z,rx,ry=rx,rz=rx,turn) {
    this.add(c, new THREE.SphereGeometry(1,14,8), [x,y,z], [rx,ry,rz], turn);
  }

  rail(c,a,b,r,top=r,n=8) {
    const start = new THREE.Vector3(...a);
    const delta = new THREE.Vector3(...b).sub(start);
    const center = start.addScaledVector(delta,.5);
    const shape = new THREE.CylinderGeometry(top,r,delta.length(),n);
    this.add(c, shape, center.toArray(), undefined, new THREE.Quaternion().setFromUnitVectors(Y,delta.normalize()));
  }

  ring(c,x,y,z,r,tube,axis='y',n=24) {
    const ring = new THREE.TorusGeometry(r,tube,6,n).rotateX(-PI/2);
    this.add(c, ring, [x,y,z], undefined, axisRotation[axis]);
  }

  // A chamfered plate in the XZ plane.
  plate(c, outline, y, h, bevel=0) {
    const path = new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,-z)));
    const shape = new THREE.ExtrudeGeometry(path,{
      depth:h, bevelEnabled:bevel>0, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1
    });
    shape.rotateX(-PI/2);
    this.add(c, shape, [0,y,0]);
  }

  teeth(c,x,y,z,r,w,h,d,count) {
    for (let i=0;i<count;i++) {
      const a = TAU*i/count;
      this.box(c,x+r*Math.cos(a),y,z+r*Math.sin(a),w,h,d,[0,-a,0]);
    }
  }

  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    return g;
  }
}

export function mold(key,build) {
  if (!molds.has(key)) {
    const b = new Foundry();
    build(b);
    molds.set(key,b.finish());
  }
  return molds.get(key);
}
