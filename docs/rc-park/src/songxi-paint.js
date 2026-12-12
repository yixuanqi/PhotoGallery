import { SONGXI_PATHS } from './songxi-trails.js';
import { forestSteps, forestBand } from './songxi-relief.js';

const woodland = '#91a36a';
const hardpack = '#cfaa77';
const dirt = '#bc9160';
const technical = new Set(['creek','steps','pitNorth','sand','lumber','shortcut']);
const trails = Object.entries(SONGXI_PATHS).filter(([name]) => name !== 'bypass');

// Coordinates, radii and stroke widths on this canvas are in world metres.
function paint(ctx, rng) {
  function oval(x,z,a,b,color,rotation=0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,z,a,b,rotation,0,2*Math.PI);
    ctx.fill();
  }
  function line(points,width,color) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i=1;i<points.length;i++) ctx.lineTo(...points[i]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  // Paint all shoulders before all centres so a side road never splits a junction.
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = woodland;
  ctx.fillRect(-48,-36,96,72);
  for (let i=0;i<900;i++) {
    const x = 96*rng()-48, z = 72*rng()-36;
    oval(x,z,1+rng()*5,0.3+rng()*2.4,i%2 ? '#49655333' : '#d2c46a31',Math.sin(x*0.24-z*0.14));
  }
  // A broad belt of weathered stone around the summit and layered quarry strata.
  oval(-4,-25,12,6,'#aca26997',-0.15);
  oval(-4,-24,4,3,'#b79a73');
  oval(-29,-17,6.3,5.1,'#aa9167');
  oval(-32,4,11.5,10,'#d6ac6e');
  for (let i=0;i<130;i++) {
    const a = rng()*Math.PI*2, r = Math.sqrt(rng());
    oval(-32+9*r*Math.cos(a),4+9*r*Math.sin(a),0.45+1.2*rng(),0.08+0.22*rng(),
      i%3 ? '#f1d49072' : '#9a673955',-0.17+0.21*Math.sin(a));
  }
  // Broken quarry bands follow the basin, with alternating exposed mineral seams.
  for (const [radius,color] of [[1,'#d8b993'],[0.94,'#a67653'],[0.85,'#e8c899'],[0.82,'#bf926d'],
    [0.71,'#987355'],[0.69,'#ae8265'],[0.63,'#f2d8ad'],[0.61,'#b18568'],[0.53,'#926449'],
    [0.49,'#c19b75'],[0.39,'#9a7356'],[0.35,'#a18162']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i=0;i<84;i++) {
      const a = i*Math.PI/42;
      const r = radius * (1+0.057*Math.sin(5*a) + 0.042*Math.sin(8*a) + 0.055*rng());
      ctx.lineTo(4 + 8*r*Math.cos(a),12 + 6*r*Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
  }
  for (let i=0;i<1250;i++) {
    const a = Math.PI*2*rng(), r = 0.29 + 0.79*rng();
    oval(4+8*r*Math.cos(a),12+6*r*Math.sin(a),0.035+rng()*0.23,0.028+rng()*0.069,
      i%3 ? '#57382835' : '#ffddae4d',a+1.57);
  }
  oval(29,16,5.4,2.6,'#735742');
  oval(23,-8.5,2.4,4,'#856040');
  oval(-8,24,4.85,3.65,'#c4a889');
  oval(-14,21,4.15,2.17,'#b19168');
  oval(-14,7.6,4.55,2.43,'#b19168');

  for (const [name,points] of trails) {
    const narrow = technical.has(name);
    const width = narrow ? 1.1 : 2.0;
    line(points,width+0.5,'#65513263');
    line(points,width+0.26,'#c5ae77ab');
  }
  for (const [name,points] of trails) {
    const width = technical.has(name) ? 1.1 : 2.0;
    const paint = name === 'jump' ? '#bf8054' : name === 'sand' ? '#e0b66b' : name === 'creek' || name === 'steps' ? '#976d4b' :
      name === 'table' || name === 'waves' ? dirt : hardpack;
    line(points,width,paint);
    line(points,width-0.27,'#eee1b51b');
  }

  for (const [name,points] of trails) {
    // Interrupted parallel tyre wear and shoulder gravel, following the trail tangent.
    const width = technical.has(name) ? 1.1 : 2;
    let phase = 0;
    for (let j=1;j<points.length;j++) {
      const [x,z] = points[j-1], [x2,z2] = points[j];
      const len = Math.hypot(x2-x,z2-z);
      const u = (x2-x)/len, v = (z2-z)/len;
      for (let d=0;d<len;d+=0.13) {
        const offset = 0.084*Math.sin(2.1*(d+phase)) + 0.09*Math.sin(0.67*(d+phase));
        const xx = x + d*u, zz = z + d*v;
        const angle = Math.atan2(v,u);
        for (const side of [-1,1]) {
          const edge = side*(width/2 + 0.28*rng() - 0.11);
          oval(xx - v*edge,zz + u*edge,0.03+rng()*0.15,0.03+rng()*0.08,
            rng()<0.55 ? '#79542e45' : '#f5dda264',angle);
          if (rng()<0.13) continue;
          const track = offset + side*0.144;
          oval(xx-v*track,zz+u*track,0.13+rng()*0.14,0.03+rng()*0.045,
            rng()<0.56 ? '#8454321b' : '#88643e2b',angle);
        }
      }
      phase += len;
    }
  }

  // Garnet soil at the crest and a lighter worn take-off lip.
  for (const [z,band] of [[16,0.10],[14.5,0.18],[13,0.26]]) {
    line([[-17.7,z],[-16.3,z]],band,'#f5cd816f');
    line([[-17.6,z+0.38],[-16.4,z+0.38]],0.13,'#9152384e');
  }
  line([[-14.7,15.6],[-13.3,15.6]],0.075,'#fae5a6');
  line([[-14.7,14.85],[-13.3,14.85]],0.065,'#fae5a6');
  for (const x of [-20,-17,-14,-11]) {
    for (const z of [19.55,19.86]) line([[x-0.31,z],[x,z-0.18],[x+0.31,z]],0.065,'#fff3bad7');
  }
  for (let i=0;i<10;i++) {
    const x = -20.75 + i*0.15;
    line([[x,15.4],[x+0.085,15.5]],0.09,i%2 ? '#ffe5ab' : '#542c20');
  }
  for (let i=0;i<165;i++) {
    const x=26+6*rng(), z=15.3+1.4*rng();
    oval(x,z,0.048+rng()*0.10,0.05+rng()*0.08,i%2 ? '#c7b7a375' : '#533c3085',rng());
  }
  for (const { z,x,direction,kind } of forestSteps) {
    const rock = kind === 'rock';
    const { slope, halfLength, halfWidth } = forestBand;
    ctx.save();
    ctx.transform(1,-slope*direction,0,1,x,z);
    ctx.fillStyle = rock ? '#635f56' : '#634732';
    ctx.fillRect(-halfLength,-halfWidth,2*halfLength,2*halfWidth);
    ctx.fillStyle = rock ? '#aea497' : '#c2985e';
    ctx.fillRect(-.35,-.035,.70,.07);
    ctx.restore();
  }
  for (const [west,centre,halfWidth] of [[26,12,1.03],[-32,-20.5,0.65]]) {
    for (let i=0;i<32;i++) {
      const x=west+6*i/32;
      ctx.fillStyle = ['#995734','#af724b','#b97c51','#a36742'][i%4];
      ctx.fillRect(x,centre-halfWidth,6/32,2*halfWidth);
      ctx.fillStyle = '#4d392b99';
      ctx.fillRect(x,centre-halfWidth,0.028,2*halfWidth);
      for (const side of [-1,1]) oval(x+0.09,centre+side*(halfWidth-0.10),0.026,0.026,'#412c24');
    }
  }
  // A reproducible scattering of paint flecks, without random collision objects.
  for (let i=0;i<55000;i++) {
    ctx.fillStyle = i%2 ? '#fff8bb2d' : '#47361e24';
    ctx.fillRect(96*rng()-48,72*rng()-36,0.035+0.10*rng(),0.02+0.047*rng());
  }
}

// Repeat a fine gravel layer separately. A single atlas at the same near-camera
// texel density would need several hundred MB for the whole park.
function gritMap(pc, app, rng) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const ctx = tile.getContext('2d',{alpha:false});
  ctx.fillStyle = '#bbbbbb';
  ctx.fillRect(0,0,512,512);
  for (let i=0;i<15500;i++) {
    const x = 512*rng(), y = 512*rng();
    const w = 0.45 + rng()**4 * 4.6;
    ctx.fillStyle = i%3 ? '#674c3925' : '#ffffef48';
    ctx.beginPath();
    ctx.ellipse(x,y,w,w*0.47,0.7-rng()*1.4,0,Math.PI*2);
    ctx.fill();
  }
  const texture = new pc.Texture(app.graphicsDevice,{name:'Songxi fine gravel',mipmaps:true,anisotropy:8,
    addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT});
  texture.setSource(tile);
  return texture;
}

export function songxiFinish(pc, app) {
  const canvas = document.createElement('canvas');
  const pixels = 32;
  canvas.width = pixels*96;
  canvas.height = pixels*72;
  const ctx = canvas.getContext('2d',{alpha:false});
  ctx.scale(pixels,pixels);
  ctx.translate(48,36);
  let seed=81791;
  const rng = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
  paint(ctx,rng);
  const map = new pc.Texture(app.graphicsDevice,{name:'Songxi painted paths',mipmaps:true,anisotropy:8,
    flipY:false,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
  map.setSource(canvas);
  const material = new pc.StandardMaterial();
  material.diffuse.set(1,1,1);
  material.gloss = 0.04;
  material.diffuseMap = map;
  material.diffuseDetailMap = gritMap(pc,app,rng);
  material.diffuseDetailMapTiling.set(32,24);
  material.diffuseDetailMode = pc.DETAILMODE_OVERLAY;
  material.update();
  return material;
}
