// The river and both edges of each crossing share the simulation's world units.
import { river } from '../bay/tides.js?v=0.10.0';
import { add, batch, group, mat as M } from './kit.js';
import { createPaintedBrushTexture, makeStorybookMat, seed } from './paint.js';

const {radius,half,deck,span} = river;
const tau = 2*Math.PI;
const {sin,cos} = Math;

function crossings(scene,rnd) {
  const wood = group(scene);
  const nail = new THREE.CircleGeometry(1,8).rotateX(-tau/4);
  const stroke = new THREE.CircleGeometry(1,6).rotateX(-tau/4);
  for (let i=0;i<4;i++) {
    const angle = i*tau/4, dx = cos(angle), dz = -sin(angle);
    function place(shape,ink,x,y,z,w,h,d,turn=0) {
      return add(wood,shape,ink,(radius+x)*dx-z*dz,y,(radius+x)*dz+z*dx,w,h,d,0,0,angle+turn);
    }
    // Shallow construction and painted edge markers instead of raised
    // guardrails: a driver can turn off the deck onto a flat at low tide.
    place('box',M.brown,0,.06,0,2*span,.12,2*deck);
    const width = 2*span/13;
    for (let n=-6;n<=6;n++) {
      const x = n*width;
      place('box',n%3 ? M.boards : M.woodWarm,x,.123,0,width-.022,.074,2*deck-.045);
      for (const sign of [-1,1]) {
        place(nail,M.brown,x,.165,sign*(deck-.35),.058,1,.058);
        const z = sign*(.4+rnd()*1.28);
        place(stroke,M.sand,x+(rnd()-.5)*.32,.166,z,.021,1,.23+rnd()*.58,(rnd()-.5)*.08);
      }
    }
    for (const sign of [-1,1]) {
      const edge = sign*(deck-.105);
      place('box',M.brown,0,.17,edge,2*span,.066,.19);
      // Red and cream striped timber caps mark the four bridge mouths.
      for (const end of [-1,1]) {
        const x = end*(span-.23);
        place('post',M.brown,x,.179,edge,.142,.35,.142);
        place('post',M.hullCream,x,.282,edge,.147,.09,.147);
        place('post',M.accentCoral,x,.373,edge,.151,.11,.151);
        for (let k=0;k<3;k++)
          place('box',k===1 ? M.hullCream : M.accentCoral,end*(span-.64-k*.31),.22,edge,.31,.05,.18);
      }
    }
  }
  batch(wood);
}

function band(scene,name,width,ink) {
  const geo = new THREE.RingGeometry(radius-width,radius+width,192).rotateX(-tau/4);
  const mesh = new THREE.Mesh(geo,ink);
  mesh.name = name;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function channel(scene) {
  const ink = makeStorybookMat(createPaintedBrushTexture('#2785b4','#19568e','#67d4ea'));
  ink.map.repeat.set(6,6);
  const current = band(scene,'deep-water',half,ink);
  // Cache the full extent before narrowing the channel. The first frame
  // visible in the camera might only be a tiny sliver of the rising tide.
  current.geometry.computeBoundingSphere();
  const p = current.geometry.attributes.position;
  p.setUsage(THREE.DynamicDrawUsage);
  const unit = [];
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x,z);
    unit.push({x:x/r,z:z/r,side:r<radius?-1:1});
  }
  const foam = [-1,1].map(side=>{
    const rim = band(scene,'breaking-wave',.042,M.foam);
    // The breaking edge scallops slightly about the exact blocking radius.
    const points = rim.geometry.attributes.position;
    for (let i=0;i<points.count;i++) {
      const x = points.getX(i), z = points.getZ(i), a = Math.atan2(z,x);
      const r = 1+(.043*sin(29*a)+.027*sin(47*a+side))/radius;
      points.setXYZ(i,r*x,0,r*z);
    }
    rim.position.y = .006;
    return {rim,side};
  });
  let previous;
  return (deep,t)=>{
    current.visible = deep>0;
    for (const {rim,side} of foam) {
      rim.visible = current.visible;
      rim.scale.setScalar((radius+side*deep)/radius);
      rim.rotation.y = side*t*.038;
    }
    if (!current.visible) return;
    ink.map.offset.set(.034*t,.023*t);
    if (deep===previous) return;
    previous = deep;
    for (let i=0;i<p.count;i++) {
      const {x,z,side} = unit[i], r = radius+side*deep;
      p.setXYZ(i,r*x,0,r*z);
    }
    p.needsUpdate = true;
  };
}

export function makeTideArt(play) {
  const rnd = seed(713);
  const beach = band(play,'river-sand',half+.31,M.sand);
  beach.position.y = .033;
  // Soften the dry bank without changing the water line players steer by.
  const edge = beach.geometry.attributes.position;
  for (let i=0;i<edge.count;i++) {
    const x = edge.getX(i), z = edge.getZ(i), a = Math.atan2(z,x);
    const k = 1+(.12*sin(21*a)+.06*sin(34*a))/radius;
    edge.setXYZ(i,k*x,0,k*z);
  }
  const bed = group(play), surface = group(play);
  const mint = makeStorybookMat(createPaintedBrushTexture('#88dbca','#4cb6b2','#f3f4b9'));
  mint.map.repeat.set(6,6);
  band(surface,'wading-flats',half,mint).position.y = -.012;
  const drawDeep = channel(surface);
  const streak = new THREE.CircleGeometry(1,7).rotateX(-tau/4);
  // Warm pebbles show through the shallows and vanish as the channel fills.
  for (let i=0;i<190;i++) {
    const a = rnd()*tau, r = radius+(rnd()-.5)*(2*half-.46);
    add(bed,streak,i%3 ? M.pond : M.bright,r*cos(a),0,r*sin(a),.055+rnd()*.12,1,.04+rnd()*.04,0,0,-a);
  }
  batch(bed).traverse(o=>{o.castShadow=false;});
  const ripples = group(surface);
  for (let i=0;i<126;i++) {
    const a = rnd()*tau, r = radius+(rnd()-.5)*(2*half-.42);
    add(ripples,streak,M.foam,r*cos(a),.016,r*sin(a),.02+.03*rnd(),1,.1+.35*rnd(),0,0,-a);
  }
  batch(ripples).traverse(o=>{o.castShadow=false;});
  crossings(play,rnd);
  return g=>{
    const {level,deep} = g.tide;
    surface.position.y = .057+.035*level;
    bed.position.y = surface.position.y-.006;
    ripples.rotation.y = .035*g.time;
    drawDeep(deep,g.time);
  };
}
