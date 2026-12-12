// Wind Chime Isles. East, west, south and north meet at a painted compass.
// The only solid landmarks on the lawn come from the simulation's cover list.
import { add, batch, group, mat as M } from './kit.js';
import { seed } from './paint.js';
import { makeChimes } from './chimes.js';
import { makeFerryArt, wheat } from './ferry-art.js?v=0.13.0';
import { makeArena } from './meadow.js?v=0.13.0';
import { makeTideArt } from './tide-art.js?v=0.13.0';
import { makeBeacon } from './beacon.js?v=0.13.0';
import { isles } from '../bay/expedition.js?v=0.13.0';
import { terrainAt, trailDistance, trailRadius, mudDistance } from '../bay/terrain.js?v=0.13.0';
import { surfaceArt,terrainCover } from './terrain-art.js?v=0.13.0';

const tau = 2*Math.PI, water = -.58, edge = isles.bounds.x;
const { sin, cos, abs, hypot } = Math;
const smooth = THREE.MathUtils.smoothstep;
const east = [1,1.04,1.25], west = [1.78,.96,.83];
const south = [1.81,.91,1.63], north = [.78,.89,1.27];

function meadow(scene,mapId) {
  const ferry=mapId==='ferry', segments=edge*6;
  const lawn = new THREE.PlaneGeometry(2*edge,2*edge,segments,segments).rotateX(-Math.PI/2);
  const {position,uv} = lawn.attributes, colors = new Float32Array(position.count*3);
  // The meadow and wheat textures have different pigments. Both should
  // yield a light ochre express lane and a dark clay shortcut in the rain.
  const roadInk=ferry ? [1.52,.99,1.04] : [1.98,1.06,1.23];
  const mudInk=ferry ? [.91,.5,.62] : [1.23,.47,.62];
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i), z = position.getZ(i), d = hypot(x,z);
    const side = x>0 ? east : west, end = z>0 ? south : north;
    const ripple = sin(.67*x+.18*z)+.47*cos(z*1.07);
    const blend = smooth(abs(x)-abs(z)+ripple,-5,5);
    const weight = smooth(d+.55*ripple,4,18);
    const shore = smooth(Math.max(abs(x),abs(z))+.08*ripple,edge-.92,edge);
    const ring = abs(d-6.8+.23*sin(4*Math.atan2(z,x)));
    const spoke = Math.min(abs(z+.76*sin(.37*x)),abs(x-.76*sin(.37*z)));
    const trail = Math.min(ring,spoke+Math.max(0,6.8-d));
    const worn = (1-smooth(trail+.13*ripple,.23,1.75))*(1-smooth(d,19,24));
    for (let k=0;k<3;k++) colors[i*3+k] = 1+weight*(end[k]+blend*(side[k]-end[k])-1);
    colors[i*3] += .045*ripple+.24*worn+.52*shore;
    colors[i*3+1] += .018*ripple+.075*worn-.075*shore;
    colors[i*3+2] += .12*worn+.11*shore;
    if (ferry) {
      // Sunlit furrows run along each riverbank. Leave the central lawn
      // and lighthouse noticeably greener, as on the original island.
      const field=weight*(1-smooth(trail,0,3)*.3);
      const furrow=.5+.5*cos(5.25*(abs(x)-abs(z))+.45*ripple);
      colors[i*3] += field*(.22+.085*furrow);
      colors[i*3+1] += .075*field;
      colors[i*3+2] -= .12*field;
    }
    const road=trailDistance(mapId,x,z), clay=mudDistance(mapId,x,z);
    const grain=.065*(sin(6*x+z)+cos(4*z-1.5*x));
    const mud=1-smooth(clay+grain,-.28,.22);
    const path=1-smooth(road+grain,trailRadius-.23,trailRadius+.16);
    // Broken wheel ruts and darker earth at the lips of the puddles.
    const shade=1-.14*(1-smooth(abs(road-.7+grain*.35),0,.39))
      -.18*(1-smooth(abs(road-trailRadius+.11+grain),.05,.4));
    const damp=1-.24*(1-smooth(abs(clay+.36+grain),0,.31));
    for (let k=0;k<3;k++) {
      const p=i*3+k;
      colors[p]+=mud*(mudInk[k]*damp-colors[p]);
      colors[p]+=path*(roadInk[k]*shade-colors[p]);
    }
    uv.setXY(i,x/7.7,-z/7.7);
  }
  lawn.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const grass = M.meadowGrass.clone();
  if (ferry) grass.map=wheat();
  grass.vertexColors = true;
  const ground = new THREE.Mesh(lawn,grass);
  ground.name = 'wind-chime-isles';
  ground.receiveShadow = true;
  scene.add(ground);

  // The exact square edge remains visible even where the beach undulates.
  const lip = [], faces = [];
  for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    for (let i=0;i<edge*4;i++) {
      const x = dx*(i*.5-edge)+dz*edge, z = dz*(i*.5-edge)-dx*edge;
      const width = .66+.19*sin(i*.47)+.13*cos(i*.75);
      lip.push(x,0,z,x+(i ? dz : Math.sign(x))*width,water-.08,z-(i ? dx : -Math.sign(z))*width);
    }
  }
  for (let i=0;i<lip.length/3;i+=2) {
    const j = (i+2)%(lip.length/3);
    faces.push(i,j,i+1, i+1,j,j+1);
  }
  const sand = new THREE.BufferGeometry();
  sand.setAttribute('position',new THREE.Float32BufferAttribute(lip,3));
  sand.setIndex(faces);
  sand.computeVertexNormals();
  const beach = new THREE.Mesh(sand,M.sand);
  beach.receiveShadow = true;
  scene.add(beach);
}

// A printed compass, no raised fixtures along the four approaches.
function compass(scene) {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 512;
  const c = paper.getContext('2d');
  c.translate(256,256);
  c.strokeStyle = '#fff7bc';
  c.lineWidth = 4;
  for (let i=0;i<4;i++) {
    c.fillStyle = ['#9de9de','#ffadaa','#ffd155','#3f9871'][i];
    c.beginPath();
    c.arc(0,0,189,-.62,.62);
    c.stroke();
    c.beginPath();
    c.moveTo(66,-59);
    c.lineTo(220,0);
    c.lineTo(66,59);
    c.closePath();
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(70,0);
    c.lineTo(214,0);
    c.stroke();
    for (let j=-4;j<=4;j++) {
      const a = tau/40*j;
      c.beginPath();
      c.arc(230*cos(a),230*sin(a),j%2 ? 3 : 5,0,tau);
      c.fill();
      c.stroke();
    }
    c.rotate(tau/4);
  }
  const print = new THREE.Mesh(new THREE.PlaneGeometry(10.8,10.8),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(paper), transparent:true, opacity:.52, depthWrite:false
  }));
  print.position.y = .009;
  print.rotation.x = -Math.PI/2;
  print.renderOrder = -2;
  scene.add(print);
}

function lighthouse(props,x,z,r) {
  const post = (m,y,radius,h) => add(props,'post',m,x,y,z,radius,h,radius);
  post(M.stairMoss,.16,r,.32);
  post(M.stairStone,.31,r*.94,.14);
  post(M.treeFoliage2,.39,r*.86,.09);
  post(M.brown,.47,1.02,.15);
  for (let i=0;i<4;i++) post(i%2 ? M.accentCoral : M.hullCream,.75+i*.46,.9-i*.076,.47);
  for (const y of [.89,1.76]) {
    const depth = y===.89 ? .875 : .731;
    add(props,'post',M.ochre,x,y,z+depth,.199,.087,.199,0,tau/4);
    add(props,'post',M.pine,x,y,z+depth+.045,.144,.045,.144,0,tau/4);
  }
  post(M.brown,2.39,.95,.15);
  post(M.hullCream,2.49,.93,.08);
  post(M.headlightGlow,2.86,.49,.7);
  for (let i=0;i<8;i++) {
    const a = tau*(i+.5)/8;
    add(props,'post',M.brown,x+.49*sin(a),2.86,z+.49*cos(a),.047,.72,.047);
    add(props,'post',M.ochre,x+.86*sin(a),2.66,z+.86*cos(a),.03,.28,.03);
  }
  add(props,new THREE.TorusGeometry(.86,.037,5,24),M.ochre,x,2.8,z,1,1,1,0,tau/4);
  post(M.berry,3.21,.73,.11);
  add(props,'cone',M.accentCoral,x,3.52,z,.76,.61,.76);
  add(props,'oval',M.accentYellow,x,3.88,z,.13,.16,.13);
  for (const s of [-1,1]) {
    add(props,'oval',M.treeFoliage1,x+s*1.31,.57,z+.3,.46,.45,.69);
    add(props,'oval',M.lime,x+s*1.1,.54,z+.89,.36,.36,.33);
  }
  for (let i=0;i<4;i++)
    add(props,'box',M.stairStone,x,.4-.082*i,z+1.03+.27*i,.92,.18,.29);
}

function hive(props,x,y,z,r) {
  for (const [i,w] of [1,.98,.84,.59,.32].entries())
    add(props,'oval',i%2 ? M.ochre : M.accentYellow,x,y+(.23+i*.239)*r,z,w*r,.32*r,w*r);
  add(props,'oval',M.brown,x,y+.43*r,z+.91*r,.23*r,.28*r,.08*r);
  add(props,'box',M.woodWarm,x,y+.21*r,z+1.01*r,.53*r,.07*r,.23*r);
}

function coverArt(props,{x,z,r,kind}) {
  if (kind==='light') return lighthouse(props,x,z,r);
  if (kind!=='orchard') return terrainCover(props,x,z,r,kind);
  const valley = -x>abs(z), pink = z>=abs(x), forest = -z>=abs(x);
  add(props,'post',forest ? M.brown : M.stairMoss,x,.17,z,r,.34,r);
  if (forest) {
    add(props,'post',M.woodWarm,x,.53,z,.94*r,.97,.94*r);
    for (const [i,width] of [.91,.81,.62,.54,.28,.21].entries())
      add(props,'post',i%2 ? M.sand : M.ochre,x,1.02+.014*i,z,width*r,.025,width*r);
    for (const s of [-1,1]) {
      add(props,'oval',M.bright,x+s*.46*r,1.21,z-.14,.12,.22,.12);
      add(props,'oval',M.berry,x+s*.46*r,1.37,z-.14,.28,.18,.28);
      add(props,'bud',M.bright,x+s*.46*r+.08,1.52,z-.07,.06,.032,.055);
    }
  } else if (valley) {
    add(props,'post',M.woodWarm,x,.39,z,.91*r,.24,.91*r);
    hive(props,x,.49,z,.68*r);
  } else {
    add(props,'oval',M.stairMoss,x,.38,z,r,.5,r);
    add(props,'oval',pink ? M.treeFoliageSakura : M.stairStone,x,.79,z-.09*r,.84*r,.59,.78*r);
    add(props,'oval',pink ? M.blush : M.treeFoliage2,x-.16*r,1.24,z-.1*r,.53*r,.21,.41*r);
  }
  for (let i=0;i<7;i++) {
    const a = (i-3)*.49;
    if (valley && Math.abs(i-3)<2) continue;
    const px = x+.78*r*sin(a), pz = z+.78*r*cos(a), h = .54+.1*cos(i*4);
    add(props,'oval',i%2 ? M.lime : M.treeFoliage1,px,h,pz,.198*r,.34,.198*r);
    add(props,'bud',i%2 ? M.bright : pink ? M.treeFoliageSakura : M.accentYellow,px,h+.31,pz,.12,.15,.12);
  }
}

// Paint scattered blossoms and brush strokes well below the tracks.
// Pack all dabs directly in one buffer, including their individual colours.
function sprinkles(scene,rnd,mapId) {
  const grassCount = 2650, flowerCount = 300;
  const paint = M.bright.clone();
  paint.color.setHex(0xffffff);
  const marks = new THREE.InstancedMesh(new THREE.CircleGeometry(1,6).rotateX(-tau/4),
    paint,grassCount+flowerCount*3*6);
  const pose = new THREE.Object3D();
  let count = 0;
  function dab(m,x,y,z,w,d,a=0) {
    pose.position.set(x,y,z);
    pose.rotation.y = a;
    pose.scale.set(w,1,d);
    pose.updateMatrix();
    marks.setMatrixAt(count,pose.matrix);
    marks.setColorAt(count++,m.color);
  }
  for (let i=0;i<grassCount;i++) {
    const x = (rnd()-.5)*(2*edge-1), z = (rnd()-.5)*(2*edge-1);
    const surface=terrainAt(mapId,x,z);
    if (surface==='trail') {
      dab(i%3 ? M.bright : M.ochre,x,.011,z,.06+.12*rnd(),.045,rnd()*.5);
      continue;
    }
    if (surface==='mud') {
      dab(i%3 ? M.brown : M.peach,x,.012,z,.13+.23*rnd(),.033);
      continue;
    }
    const north = -z>abs(x), west = -x>abs(z), south = z>abs(x);
    const tone = north ? M.leaf : west ? M.ochre : south ? M.treeFoliageSakura : M.lime;
    dab(i%6 ? tone : M.sand,x,.011,z,.08+.14*rnd(),.058,rnd()*1.9-.95);
  }
  for (let i=0;i<flowerCount;i++) {
    const x = (rnd()-.5)*(2*edge-1.5), z = (rnd()-.5)*(2*edge-1.5);
    if (hypot(x,z)<5 || Math.min(abs(x),abs(z))<2.5 ||
        trailDistance(mapId,x,z)<trailRadius+.45 || mudDistance(mapId,x,z)<.45) continue;
    for (let n=0;n<3;n++) {
      const px = x+rnd()-.5, pz = z+rnd()-.5, size=.061+rnd()*.05;
      const m = n ? M.bright : z>abs(x) ? M.blush : M.duckYellow;
      for (let k=0;k<5;k++) {
        const a = k*tau/5;
        dab(m,px+size*sin(a),.022,pz+size*cos(a),size*.67,size*.9,a);
      }
      dab(n ? M.duckYellow : M.bright,px,.028,pz,size*.67,size*.67);
    }
  }
  marks.count = count;
  marks.receiveShadow = true;
  scene.add(marks);
}

function seaside(scene,rnd) {
  const grove = group(scene), waves = group(scene);
  add(scene,'box',M.river,0,water-.2,0,174,.4,174).castShadow = false;
  const dab = new THREE.CircleGeometry(1,6).rotateX(-tau/4);
  for (let i=0;i<900;i++) {
    const u = (rnd()-.5)*2*(edge+13), v = (i%2 ? 1 : -1)*(edge+.5+rnd()*13);
    add(waves,dab,i%3 ? M.foam : M.pond,i%4<2 ? u : v,water+.009,i%4<2 ? v : u,
      .14+.46*rnd(),1,.032+.077*rnd());
  }
  function tree(x,z,s,tint) {
    add(grove,'post',M.woodWarm,x,.97*s,z,.177*s,1.94*s,.177*s);
    if (tint===M.pine) {
      for (let i=0;i<3;i++) {
        const r = (1.15-.19*i)*s;
        add(grove,'cone',i%2 ? M.leaf : M.pine,x,(1.44+i*.76)*s,z,r,1.72*s,r);
      }
    } else {
      for (const [dx,h,dz,r] of [[0,2.42,0,1.11],[-.68,1.88,.14,.84],[.77,1.91,-.11,.85],[-.07,1.94,.73,.76]])
        add(grove,'oval',tint,x+dx*s,h*s,z+dz*s,r*s,r*s,r*s);
    }
  }
  const offshore=edge+3.5;
  for (const axis of [-28,-17,-6,10,22,31]) {
    for (const [x,z,tint] of [[axis,-offshore,M.pine],[axis,offshore+1,M.treeFoliageSakura],
      [-offshore,axis,M.ochre],[offshore,axis,M.treeFoliage1]]) {
      add(grove,'oval',M.sand,x,water,z,3,.65,2.54);
      add(grove,'oval',M.treeFoliage2,x,water+.14,z,2.8,.63,2.29);
      tree(x,z,.96,tint);
      if (x< -edge) hive(grove,x+.97,.08,z+.67,.83);
      else if (x<edge) tree(x+1.34,z+.17,.67,tint);
      add(grove,'oval',M.treeFoliage1,x-.82,.32,z+.72,.56,.51,.52);
      for (let i=0;i<3;i++)
        add(grove,'bud',i%2 ? M.bright : M.blush,x-1.15+.29*i,.74,z+.88,.14,.14,.14);
    }
  }
  const swing = makeChimes(scene,[{x:edge+2.5,z:-6},{x:edge+2.5,z:10.98}]);
  batch(grove);
  batch(waves).traverse(o=>{o.castShadow=false;});
  return t=>{
    waves.position.set(.25*sin(.65*t),0,.14*cos(.8*t));
    swing(t);
  };
}

// Keep the painted verge inside the beach lip but entirely beyond the
// drivable footprint. Gaps at the corners leave the four inlets open.
function verge(props,rnd) {
  for (const [dx,dz,bloom] of [[1,0,M.bright],[0,1,M.blush],[-1,0,M.accentYellow],[0,-1,M.berry]]) {
    for (const t of [-28,-22,-12,-7,-3,4,9,16,23,28]) {
      for (let i=-2;i<=2;i++) {
        const r=edge-.46+rnd()*.27, p=t+i*.41;
        const x=r*dx-p*dz, z=r*dz+p*dx, h=.15+.15*rnd();
        add(props,'oval',i%2 ? M.treeFoliage1 : M.lime,x,h*.35,z,.235,h,.255);
        if (i%2) continue;
        add(props,'bud',i===0 ? M.bright : bloom,x,h*1.36,z,.148,.126,.142);
        add(props,'bud',M.ochre,x,h*1.36+.103,z,.067,.052,.066);
      }
    }
  }
}

export function makeIsles(root,cover,mapId='isles') {
  const ferry=mapId==='ferry';
  const menu = group(root), play = group(root);
  // Use the original bay as a close-up stage. Its sea and landmarks must
  // disappear completely when the camera switches to the full-size field.
  const preview = makeArena(menu,[],'bay');
  if (ferry) menu.getObjectByName('coastal-meadow').material.map=wheat();
  const rnd = seed(619);
  meadow(play,mapId);
  surfaceArt(play,mapId,rnd);
  compass(play);
  sprinkles(play,rnd,mapId);
  const props = group(play);
  verge(props,rnd);
  for (const block of cover) if (block.kind!=='mill') coverArt(props,block);
  batch(props);
  const animate = seaside(play,rnd);
  const tides = makeTideArt(play), beacon = makeBeacon(play);
  const ferries = ferry && makeFerryArt(play,cover,edge);
  return (clock,title,g)=>{
    menu.visible = title;
    play.visible = !title;
    if (title) preview(clock,true);
    else {
      animate(clock);
      tides(g);
      if (ferries) ferries(g);
      beacon(g);
    }
  };
}
