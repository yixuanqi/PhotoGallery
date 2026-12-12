import { makeStorybookMat, seed } from '../story/paint.js';

const tau = 2*Math.PI;
const paper = '#fff6d9', cocoa = '#79442d';
const teamPaint = {
  duck:['#ed5438','#ae3825',0xe94c31],
  bear:['#3185d3','#20568d',0x287bc6],
  rabbit:['#d94b91','#9c3166',0xc34487],
  squirrel:['#169768','#116449',0x138561],
};

// The outer seam of the painted canvas is exactly one base radius. The
// two loose chevrons are approach markings and carry no collision geometry.
function paintPad(team, online) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 512;
  const c = sheet.getContext('2d');
  c.translate(256,256);
  if (team === 'bear') c.scale(-1,1);
  const [ink,rim] = online ? teamPaint[team] : ['#827d71','#605f58'];
  const disk = (radius, color) => {
    c.beginPath();
    c.arc(0,0,radius,0,tau);
    c.fillStyle = color;
    c.fill();
  };
  disk(168,cocoa);
  disk(162,paper);
  disk(155,ink);
  disk(132,rim);
  disk(127,paper);
  disk(123,cocoa);
  const rnd = seed(803);
  c.save();
  c.beginPath();
  c.arc(0,0,118,0,tau);
  c.clip();
  for (let i=-3;i<=3;i++) {
    const top = 36*i-17;
    c.fillStyle = i%2 ? '#e6ab65' : '#eebe79';
    c.fillRect(-120,top,240,33);
    c.fillStyle = '#ffda94';
    c.fillRect(-120,top,240,3);
    for (let k=0;k<20;k++) {
      c.globalAlpha = .15+rnd()*.15;
      c.fillStyle = k%2 ? '#ba6635' : '#fff6ce';
      c.beginPath();
      c.ellipse(rnd()*246-123,top+4+rnd()*26,4+rnd()*24,1+rnd(),0,0,tau);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  c.restore();
  c.save();
  for (let i=0;i<16;i++) {
    c.rotate(tau/16);
    if (i%2) {
      c.fillStyle = rim;
      c.fillRect(-5,-149,10,10);
      c.fillStyle = '#ffdd88';
      c.fillRect(-4,-150,8,8);
    } else {
      c.fillStyle = paper;
      c.fillRect(-11,-157,22,25);
    }
  }
  c.restore();
  // A central patch with a chunky stitched plus. Offline camps show a
  // folded grey stripe in place of the plus, also readable without colour.
  disk(87,cocoa);
  disk(82,paper);
  disk(76,ink);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (online) {
    for (const angle of [0,Math.PI/2]) {
      c.save();
      c.rotate(angle);
      c.fillStyle = paper;
      c.fillRect(-52,-18,104,36);
      c.restore();
    }
    for (const x of [186,218]) {
      c.beginPath();
      c.moveTo(x+17,-31);
      c.lineTo(x-5,0);
      c.lineTo(x+17,31);
      c.strokeStyle = paper;
      c.lineWidth = 23;
      c.stroke();
      c.strokeStyle = ink;
      c.lineWidth = 12;
      c.stroke();
    }
  } else {
    c.fillStyle = paper;
    c.fillRect(-48,-12,96,24);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(74,74,65,.31)';
    c.fillRect(-170,-170,340,340);
  }
  const texture = new THREE.CanvasTexture(sheet);
  texture.anisotropy = 4;
  return texture;
}

// A striped supply tent on the little pier outside the playable rectangle.
// Bake the timber, canvas, stitching and flag into one vertex-painted mesh.
function supplyTent(team) {
  const trim = teamPaint[team][2];
  const cream = 0xfff2cf, honey = 0xffbe4c, bark = 0x885031;
  const pos = [], normal = [], colors = [], index = [];
  const swatch = new THREE.Color();
  function piece(g, color, x, y, z) {
    const a = g.attributes;
    const base = pos.length/3;
    g.translate(x,y,z);
    swatch.set(color);
    pos.push(...a.position.array);
    normal.push(...a.normal.array);
    for (let j=0;j<a.position.count;j++) colors.push(swatch.r,swatch.g,swatch.b);
    for (const i of g.index.array) index.push(i+base);
    g.dispose();
  }
  function box(color, x, y, z, w, h, d, roll=0) {
    piece(new THREE.BoxGeometry(w,h,d).rotateZ(roll),color,x,y,z);
  }
  function post(color, x, y, z, r, h) {
    piece(new THREE.CylinderGeometry(r,r,h,10),color,x,y,z);
  }
  for (let i=-4;i<=4;i++)
    box(i%2 ? 0xc08651 : 0xd99d60,0,-.064,.335*i,1.92,.16,.318);
  for (const side of [-1,1]) {
    for (const z of [-1.36,1.36]) {
      post(bark,side*.86,-.23,z,.102,1.01);
      post(cream,side*.86,.23,z,.11,.069);
    }
    box(cream,side*.579,.42,-.22,.12,.82,1.55);
    for (let i=-2;i<=2;i++)
      box(i%2 ? cream : trim,side*.38,1.19,-.22+i*.359,1.03,.095,.36,-side*.758);
    box(trim,side*.516,.456,.564,.276,.856,.106);
  }
  box(0x643e31,0,.43,.486,1.18,.86,.075);
  box(honey,0,1.534,-.22,.111,.107,1.93);
  box(cream,0,.968,.615,.813,.253,.086);
  box(cream,0,1.142,.615,.444,.098,.084);
  box(trim,0,.993,.673,.31,.093,.044);
  box(trim,0,.993,.674,.102,.305,.046);
  post(bark,0,1.95,-.93,.041,.94);
  post(honey,0,2.438,-.93,.091,.123);
  box(trim,.33,2.153,-.93,.645,.435,.049);
  box(cream,.3,2.153,-.93,.26,.082,.065);
  box(cream,.3,2.153,-.93,.082,.26,.065);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  const mat = makeStorybookMat(0xffffff,true);
  mat.vertexColors = true;
  const tent = new THREE.Mesh(g,mat);
  tent.castShadow = tent.receiveShadow = true;
  return tent;
}

export function makeBase(team) {
  const root = new THREE.Group();
  root.name = team+'-base';
  const active = paintPad(team,true), idle = paintPad(team,false);
  const material = makeStorybookMat(active);
  material.alphaTest = .4;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  pad.rotation.x = -Math.PI/2;
  pad.position.y = .019;
  pad.receiveShadow = true;
  const tent = supplyTent(team);
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),
    new THREE.MeshBasicMaterial({color:0xfff8c3}),32);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.frustumCulled = false;
  sparks.visible = false;
  root.add(pad,tent,sparks);
  const pose = new THREE.Object3D();
  let light = 0;
  function update(base,time,dt=1/60) {
    root.position.set(base.x,0,base.z);
    pad.scale.setScalar(base.r*256/168);
    // The camp faces inward. Position the pier beyond the matching shore
    // even when the two original factions swap sides in the archipelago.
    const side = Math.sign(base.x), end = Math.sign(base.z);
    pad.rotation.z = base.brawl ? (end ? end*Math.PI/2 : Math.PI) : 0;
    if (base.brawl) {
      tent.rotation.y = end ? Math.PI/2 : 0;
      tent.position.set(side*4,0,end*4);
    } else {
      tent.rotation.y = 0;
      tent.position.set(side*18.99-base.x,0,-.59);
    }
    material.map = base.online ? active : idle;
    tent.material.color.set(base.online ? 0xffffff : 0x9a9a93);
    light = base.online ? THREE.MathUtils.damp(light,base.healing ? 1 : 0,11,dt) : 0;
    const pulse = light*(.8+.2*Math.sin(6*time));
    material.emissive.setRGB(.06*pulse,.21*pulse,.11*pulse);
    sparks.visible = light>.01;
    if (!sparks.visible) return;
    for (let i=0;i<16;i++) {
      const t = (time*.79+i*.382)%1;
      const r = base.r*(.86+.05*Math.cos(i*7+t*4));
      const a = i*tau/16+time*.42;
      const size = Math.max(.0001, light*(.11+.046*(i%3))*Math.sin(t*Math.PI));
      pose.position.set(r*Math.cos(a),.1+2.11*t,r*Math.sin(a));
      for (let j=0;j<2;j++) {
        pose.rotation.set(-.775,0,j*Math.PI/2);
        pose.scale.set(size,.28*size,.28*size);
        pose.updateMatrix();
        sparks.setMatrixAt(i*2+j,pose.matrix);
      }
    }
    sparks.instanceMatrix.needsUpdate = true;
  }
  return {root,update};
}
