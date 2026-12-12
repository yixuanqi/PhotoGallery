// Wind Chime Bay and its neighbouring islands. Only the footprints supplied by
// the simulation rise above the field. All other solid props are offshore.
import { add, batch, group, mat } from './kit.js';
import { seed } from './paint.js';
import { makeChimes } from './chimes.js';
import { makeSeason } from './seasons.js?v=0.10.0';

const turn = 2 * Math.PI, water = -.59;
const smooth = THREE.MathUtils.smoothstep;

function pitch(scene,M,id) {
  const floor = new THREE.PlaneGeometry(36,22,96,58);
  floor.rotateX(-Math.PI / 2);
  const {position, uv} = floor.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const margin = Math.min(11 - Math.abs(z), 18 - Math.abs(x));
    const sand = 1 - smooth(margin, 0, .5+.16*Math.cos(x*1.45+z));
    // A pair of broken loops hugs the outside of the field.
    const a = Math.atan2(z/7.86, x/13.3);
    const curve = 7.86 * Math.abs(Math.hypot(x/13.3,z/7.86)-1+.028*Math.cos(a*5));
    const track = (1-smooth(curve,.16,1.19)) * (.74+.2*Math.cos(7*a));
    const mid = (1-smooth(Math.abs(z+.35*Math.sin(x*.71)),.24,1.95)) * (1-smooth(Math.abs(x),11.5,15));
    const warm = .05*Math.cos(x*.73+z*.82) + .038*Math.sin(z*1.71-x*.32);
    const faded = Math.max(track, mid*.42);
    if (id==='snow') colors.push(1+warm+.24*sand+.16*faded, 1+.14*sand+.14*faded, 1+.09*faded);
    else if (id==='orchard') colors.push(1+.53*warm+.08*sand+.045*faded, 1+.18*sand+.105*faded, 1+.27*sand+.12*faded);
    else colors.push(1 + warm + .68*sand + .27*faded,
      1 + warm*.4 - .09*sand + .069*faded, 1 + .12*sand - .051*faded);
    uv.setXY(i,x/7.9,-z/7.9);
  }
  floor.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const grass = M.meadowGrass.clone();
  grass.vertexColors = true;
  const lawn = new THREE.Mesh(floor, grass);
  lawn.name = 'coastal-meadow';
  lawn.receiveShadow = true;
  scene.add(lawn);

  const lip = [], faces = [];
  // Keep four sharp, visible corners at the actual edge of the driving area.
  function coast(x,z,u,v,n) {
    for (let i=0; i<n; i++) {
      const a = x+u*i, b = z+v*i, d = .73+.25*Math.sin(i*.52)+.12*Math.cos(i*1.08);
      lip.push(a,0,b, a+(i ? v : Math.sign(a)*.5)*d, water-.09, b-(i ? u : -Math.sign(b)*.5)*d);
    }
  }
  coast(-18,-11,.5,0,72);
  coast(18,-11,0,.5,44);
  coast(18,11,-.5,0,72);
  coast(-18,11,0,-.5,44);
  for (let i=0; i<lip.length/3; i+=2) {
    const j = (i+2)%(lip.length/3);
    faces.push(i,j,i+1,i+1,j,j+1);
  }
  const bank = new THREE.BufferGeometry();
  bank.setAttribute('position',new THREE.Float32BufferAttribute(lip,3));
  bank.setIndex(faces);
  bank.computeVertexNormals();
  const beach = new THREE.Mesh(bank,M.sand);
  beach.receiveShadow = true;
  scene.add(beach);
}

function petalPrint(scene,id) {
  // A faded illustration, printed straight onto the lawn.
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 512;
  const c = sheet.getContext('2d');
  c.translate(256,256);
  c.strokeStyle = '#fff5c7';
  c.fillStyle = '#ffef96';
  c.lineWidth = 4;
  if (id==='snow') {
    c.strokeStyle=c.fillStyle='#f7feff';
    c.lineWidth=11;
    c.lineCap='round';
    for (let i=0;i<6;i++) {
      c.rotate(turn/6);
      c.beginPath();
      c.moveTo(0,-24);
      c.lineTo(0,-185);
      for (const s of [-1,1]) for (const y of [-85,-130]) {
        c.moveTo(0,y);
        c.lineTo(s*36,y-34);
      }
      c.stroke();
      c.beginPath();
      c.arc(0,-215,8,0,turn);
      c.fill();
    }
  } else for (let i=0;i<12;i++) {
    c.rotate(turn/12);
    c.beginPath();
    c.moveTo(0,-59);
    c.bezierCurveTo(-48,-94,-33,-144,0,-155);
    c.bezierCurveTo(33,-144,48,-94,0,-59);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(0,0,208,-.212,.212);
    c.stroke();
    for (const s of [-1,1]) {
      c.beginPath();
      c.ellipse(s*20,173,13,5,s*.49,0,turn);
      c.fill();
    }
    c.beginPath();
    c.arc(208,0,6,0,turn);
    c.fill();
  }
  c.beginPath();
  c.arc(0,0,41,0,turn);
  c.fill();
  c.stroke();
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(7.6,7.6),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sheet), transparent:true, opacity:.22,depthWrite:false}));
  stamp.position.y = .009;
  stamp.rotation.x = -Math.PI/2;
  stamp.renderOrder = -2;
  scene.add(stamp);
}

export function makeArena(scene, obstacles, mapId='bay') {
  const season=makeSeason(mapId), M=season?.mat ?? mat;
  const snow=mapId==='snow';
  const rnd = seed(317);
  const grove = group(scene), distant = group(scene), waves = group(scene);
  const field = group(scene), boats = [];
  // Flat brush flecks use a six-triangle fan. Tiny petals still have
  // volume so the centre and both camera angles read the same blossom.
  const fleck = new THREE.CircleGeometry(1,6).rotateX(-Math.PI/2);
  const petal = new THREE.SphereGeometry(1,5,3);
  const stem = new THREE.OctahedronGeometry(1);
  const hill = new THREE.SphereGeometry(1,10,7);
  pitch(scene,M,mapId);
  petalPrint(scene,mapId);

  // Each shore cluster sits on its own small, rounded grass-topped islet.
  function island(x, z, w, d, y = 0) {
    add(grove, 'oval', M.sand, x, water - .08, z, w * 1.09, y - water + .02, d * 1.08);
    add(grove, 'oval', M.treeFoliage2, x, water + .16, z, w, y - water - .08, d);
  }
  function tree(x, z, s, tone, h = 0) {
    add(grove, 'post', M.woodWarm, x, h + .81*s, z, .205*s, 1.64*s, .205*s);
    add(grove, 'oval', M.brown, x, h + .08*s, z, .39*s, .19*s, .36*s);
    if (!snow) {
      for (const [dx, dy, dz, r] of [[0,1.98,0,1.12], [.73,1.63,.21,.78],
        [-.71,1.69,-.13,.82], [-.2,1.64,.49,.73],[.17,2.45,-.13,.77]]) {
        add(grove, 'oval', tone, x + dx*s, h + dy*s, z + dz*s, r*s, r*s*1.05, r*s);
      }
    }
    if (season) season.crown(grove,x,h,z,s,tone);
  }
  function mushroom(x, z, s) {
    add(grove, 'oval', M.bright, x, .23*s, z, .18*s, .4*s, .18*s);
    add(grove, 'oval', M.berry, x, .55*s, z, .46*s, .28*s, .46*s);
    for (const [dx,dy,dz] of [[-.22,.7,.27],[.21,.65,.33],[.04,.79,-.1]])
      add(grove, 'bud', M.bright, x + dx*s, dy*s, z + dz*s, .1*s, .082*s, .1*s);
  }
  function blossom(x, z, m, s, y = 0, parent = field) {
    const h = .28*s;
    add(parent, stem, M.leaf, x, y+h*.48, z, .034*s, h*.63, .04*s, -.06);
    add(parent, stem, M.lime, x+.076*s, y+h*.45, z, .133*s, .048*s, .056*s, .61);
    for (let i = 0; i < 5; i++) {
      const a = turn*i/5;
      add(parent, petal, m, x + Math.sin(a)*h*.34, y+h + Math.cos(a)*h*.31,
        z - .036*s*Math.cos(a), .085*s, .093*s, .067*s, -a);
    }
    add(parent, petal, M.accentYellow, x, y+h+.012*s, z+.053*s, .086*s, .086*s, .066*s);
  }
  function patch(x, z, count, scale, m) {
    if (season) {
      for(let i=0;i<count;i++) {
        const px=x+(rnd()-.5)*1.45, pz=z+(rnd()-.5)*.59;
        if (snow) {
          add(field,'bud',M.stairStone,px,.024,pz,.19*scale,.084*scale,.121*scale);
        } else {
          const a=turn*rnd();
          add(field,fleck,i%2 ? M.accentCoral : M.accentYellow,px,.021,pz,.225*scale,.02,.104*scale,0,0,a);
          add(field,fleck,M.brown,px,.024,pz,.148*scale,.01,.017*scale,0,0,a);
        }
      }
      return;
    }
    for (let i = 0; i < count; i++)
      blossom(x + (rnd()-.5)*1.62, z + (rnd()-.5)*.69, i%3 ? m : M.bright, (.76+rnd()*.5)*scale);
  }

  // The full-width toe stones make the circular contact area legible even
  // from a shallow angle. The overlays stay inside the supplied radius.
  const backdrop = group(scene);
  for (const {x,z,r} of obstacles) {
    if (season) {
      season.obstacle(backdrop,x,z,r);
      continue;
    }
    const props = z < 0 ? backdrop : grove;
    const stump = x*z>0;
    add(props,'post', stump ? M.brown : M.stairMoss, x,.183,z,r,.366,r);
    if (stump) {
      add(props,'post',M.woodWarm,x,.61,z,r*.89,1.07,r*.89);
      for (let k=0;k<12;k++) {
        const a = k*turn/12;
        add(props,'post',k%3 ? M.woodWarm : M.boards, x+Math.sin(a)*r*.83,.56,z+Math.cos(a)*r*.83,
          .138*r,1.06,.138*r);
      }
      for (const [radius,y,mat] of [[.85,1.13,M.brown],[.78,1.161,M.sand],
        [.59,1.182,M.ochre],[.54,1.2,M.sand],[.31,1.216,M.ochre],[.26,1.234,M.sand]])
        add(props,'post',mat,x,y,z,r*radius,.034,r*radius);
    } else {
      add(props,'oval',M.stairMoss,x,.39,z,r,.59,r);
      add(props,'oval',M.stairStone,x-.18*r,.82,z-.14*r,.74*r,.56,.68*r);
      add(props,'oval',M.stairMoss,x+.57*r,.52,z+.13*r,.36*r,.43,.59*r);
      add(props,'oval',M.treeFoliage1,x-.18*r,1.248,z-.14*r,.52*r,.13,.42*r);
      blossom(x-.12*r,z-.16*r,M.bright,.67,1.36,props);
      blossom(x-.37*r,z-.13*r,M.accentYellow,.52,1.33,props);
    }
    for (let i=0;i<6;i++) {
      const a = (i-2.5)*.39 + (x>0 ? -.43 : .43);
      const d = (stump ? .841 : .807)*r;
      const px = x+d*Math.sin(a), pz = z+d*Math.cos(a);
      const h = .68+.13*Math.cos(2.4*i);
      add(props,'oval',i%3 ? M.treeFoliage1 : M.lime,px,h,pz,.167*r,.34,.167*r);
      blossom(px,pz,i%2 ? M.bright : M.accentCoral,.89,h+.28,props);
    }
  }
  for (let i=0; i<409;i++) {
    const s = .48+.66*rnd();
    add(field,fleck,i%2 ? M.lime : M.treeFoliage1, rnd()*35.4-17.7,.012,rnd()*21.4-10.7,
        .19*s,.018,.061*s,0,0,.66*rnd()-.33);
  }
  for (let i=0;i<122;i++) {
    const a = i*turn/122;
    if (rnd()<.38) continue;
    const radius = 1-.028*Math.cos(a*5);
    const heading = Math.atan2(7.86*Math.cos(a), -13.3*Math.sin(a));
    for (const side of [-1,1]) {
      const offset = side*(.42+.062*rnd());
      add(field,fleck,i%4 ? M.lime : M.sand,
        13.3*radius*Math.cos(a)+offset*Math.sin(heading),.014,
        7.86*radius*Math.sin(a)-offset*Math.cos(heading),
        .14+.1*rnd(),.017,.063,0,0,-heading);
    }
  }
  for (const side of [-1,1]) {
    for (let x=-16.5;x<17;x+=2.52+1.77*rnd()) {
      patch(x,side*(10.38-.34*rnd()),5+Math.floor(rnd()*3),1.04,rnd()>.45 ? M.accentCoral : M.bright);
      for (let i=0;i<3;i++) {
        const r = .28+.28*rnd();
        add(grove,'bud',i%2 ? M.stairStone : M.stairMoss,x+i*.58,water+.08,side*(11.6+.32*rnd()),r,r*.65,r*.77);
      }
    }
    for (const z of [-7.56,-4.26,3.25,5.8,8.13])
      patch(side*16.69,z,4,.86,M.bright);
    for (const [x,z] of [[3.13,-6.2],[7.14,1.86],[10.41,-3.4],[2.6,5.44],[8.45,5.67],[13.61,-1.36]])
      patch(x*side,z*side,3,.73,rnd()>.64 ? M.blush : M.bright);
  }

  // The two tall landmarks are behind the far shoreline. The front water
  // stays low and open even when a vehicle drives tight against the edge.
  for (const side of [-1,1]) {
    island(side*15.59,-14.81,4.08,2.53);
    tree(side*15.6,-14.92,1.36,M.treeFoliageSakura);
    tree(side*17.94,-14.82,.93,M.treeFoliage1);
    mushroom(side*14.42,-13.87,.94);
    mushroom(side*13.86,-13.84,.62);
    island(side*20.84,-7.81,1.98,3.23);
    tree(side*20.74,-8.27,.85,M.treeFoliage2);
    tree(side*20.75,-6.38,.64,M.treeFoliageSakura);
    island(side*13.1,-13.75,1.36,1.31);
    island(side*4.88,-17.71,2.78,2.2);
    tree(side*5.62,-17.76,side>0 ? .72 : .96,M.treeFoliage1);
    tree(side*4.03,-17.45,side>0 ? .94 : .64,M.treeFoliageSakura);
  }
  const chimes = makeChimes(scene,[{x:-11.91,z:-13.75},{x:11.91,z:-13.75}]);

  function lighthouse(x, z, s) {
    island(x, z, 3.51*s, 2.8*s);
    const band = (m, base, h, r) =>
      add(grove, 'post', m, x, (base+h/2)*s, z, r*s, h*s, r*s);
    band(M.brown, 0, .4, 1.46);
    for (let j = 0; j < 4; j++)
      band(j%2 ? M.accentCoral : M.hullCream, .4+j*.97, .98, 1.27-.115*j);
    band(M.brown,4.24,.26,1.27);
    band(M.hullCream,4.45,.17,1.23);
    band(M.headlightGlow,4.61,1.05,.67);
    for (const side of [-1,1]) {
      add(grove,'post',M.brown,x+side*.53*s,5.15*s,z+.36*s,.074*s,1.12*s,.074*s);
      add(grove,'post',M.pine,x,(2+side*.98)*s,z+(1.138-.115*side)*s,.225*s,.27*s,.225*s,0,Math.PI/2);
    }
    add(grove,'cone',M.berry,x,6.09*s,z,1.02*s,.99*s,1.02*s);
    add(grove,'oval',M.accentYellow,x,6.58*s,z,.18*s,.18*s,.18*s);
    for (const side of [-1,1])
      add(grove,'oval',M.treeFoliage1,x+side*1.78*s,.28*s,z-.15*s,.77*s,.64*s,.71*s);
  }
  lighthouse(-8.83,-14.96,.692);

  function windmill(x,z) {
    island(x,z,2.56,2.06,.12);
    add(grove,'post',M.stairMoss,x,.24,z,1.48,.44,1.48);
    add(grove,new THREE.CylinderGeometry(.76,1.12,2.96,16),M.hullCream,x,1.89,z,1,1,1);
    add(grove,'cone',M.accentCoral,x,3.77,z,1.08,1.12,1.08);
    add(grove,'box',M.woodWarm,x,.81,z+1.07,.57,.74,.13);
    add(grove,'post',M.pine,x,1.63,z+1.01,.19,.16,.19,0,Math.PI/2);
    const rotor = group(scene,x,2.79,z+1.12);
    add(rotor,'post',M.brown,0,0,0,.21,.37,.21,0,Math.PI/2);
    add(rotor,'oval',M.accentYellow,0,0,.22,.159,.155,.096);
    for (let j=0;j<4;j++) {
      const a = j*Math.PI/2, u = Math.cos(a), v = Math.sin(a);
      add(rotor,'box',M.woodWarm,-.93*v,.93*u,0,.11,1.86,.084,a);
      add(rotor,'box',M.hullCream,.191*u-1.1*v,.191*v+1.1*u,.03,.36,1.47,.055,a);
      add(rotor,'box',M.accentCoral,.191*u-1.68*v,.191*v+1.68*u,.069,.36,.119,.02,a);
    }
    batch(rotor);
    return rotor;
  }
  const wheel = windmill(8.73,-15.09);
  function sailboat(x,z,s) {
    const boat = group(scene,x,water,z);
    boat.scale.setScalar(s);
    add(boat,'oval',M.boards,0,.12,0,1.57,.37,.56);
    add(boat,'oval',M.hullCream,0,.29,0,1.54,.18,.55);
    add(boat,'post',M.brown,-.12,1.69,0,.055,2.76,.055);
    add(boat,'cone',M.accentCoral,.27,3.04,0,.2,.75,.08,-Math.PI/2);
    for (const side of [-1,1])
      add(boat,'cone',side>0 ? M.bright : M.hullCream,side*.51-.05,1.69,0,
        side>0 ? .58 : .49,side>0 ? 2.29 : 1.98,.18,side*.39);
    boats.push(t => {
      boat.position.set(x+Math.sin(.25*t+z)*.93,water+Math.sin(t*1.74+x)*.046,z);
      boat.rotation.z = Math.sin(t*1.4+x)*.064;
    });
  }
  sailboat(.65,-15.53,.82);
  sailboat(-22.39,1.65,.78);
  sailboat(22.26,2.13,.76);

  add(distant,'box',M.river,0,water-.21,0,156,.42,134);
  for (let j=0;j<14;j++) {
    const x = -39+j*6;
    add(distant,hill,j%2 ? M.teal : M.pine,x,-1.21,-38-rnd()*6,9,3.1+rnd()*3.4,6);
    add(distant,hill,j%3 ? M.treeFoliage2 : M.leaf,x,-1.71,-30-rnd()*5,6,3.2+rnd()*2.1,4);
    if (j%2) continue;
    for (const dx of [-1.21,0,1.37])
      add(distant,hill,M.cloudWhite,x+dx,3.51+Math.cos(x)*.63-.44*Math.abs(dx),-26.38,
        1.75,1.14-.38*Math.abs(dx),1.13);
  }
  for (let i=0;i<488;i++) {
    const s = i%2 ? 1 : -1;
    const x = i%4<2 ? (rnd()-.5)*51 : s*(18.73+rnd()*11);
    const z = i%4<2 ? s*(11.79+rnd()*12) : (rnd()-.5)*25;
    add(waves,fleck,i%3 ? M.foam : M.pond,x,water+.008,z,.12+rnd()*.45,.012,.037+rnd()*.042);
  }

  const animate = season ? season.weather(scene) : butterflies(scene,M);
  batch(grove);
  batch(backdrop);
  for (const part of [field,waves,distant]) batch(part).traverse(o => {o.castShadow=false;});
  return (t,title) => {
    backdrop.visible = !title;
    for (const drift of boats) drift(t);
    animate(t);
    chimes(t);
    wheel.rotation.z = .6-.49*t;
    waves.position.z = .14*Math.sin(t*.81);
    waves.position.x = .3*Math.sin(t*.62);
  };
}

function butterflies(scene,M) {
  // A single instance buffer for all sixteen flapping wing lobes.
  const flight = [[-8.2,-7.4],[-13,5.21],[9.18,7.7],[6.8,-7.32]];
  const wings = new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),
    M.bright.clone(), flight.length*4);
  scene.add(wings);
  const pose = new THREE.Object3D(), flap = new THREE.Object3D();
  const large = new THREE.Matrix4().makeScale(.142,.042,.124).setPosition(.107,0,-.06);
  const small = new THREE.Matrix4().makeScale(.1,.036,.082).setPosition(.081,0,.062);
  const placement = new THREE.Matrix4();
  const tint = new THREE.Color();
  for (let i=0;i<flight.length*4;i++) {
    wings.setColorAt(i,tint.set(i%2 ? 0xffffff : i%8>3 ? 0xffc34e : 0xff9ea3));
  }
  function flutter(t) {
    flight.forEach(([x,z],i) => {
      pose.position.set(x+1.18*Math.cos(.8*t+i),.74+.28*Math.sin(2*t+i),z+.48*Math.sin(t));
      pose.rotation.y = .93*Math.sin(.9*t+i);
      pose.updateMatrix();
      for (let j=0;j<2;j++) {
        flap.rotation.set(0,0,.74+.56*Math.cos(17*t+i));
        if (j) flap.rotation.y = Math.PI;
        flap.updateMatrix();
        flap.matrix.premultiply(pose.matrix);
        wings.setMatrixAt(i*4+j*2,placement.multiplyMatrices(flap.matrix,large));
        wings.setMatrixAt(i*4+j*2+1,placement.multiplyMatrices(flap.matrix,small));
      }
    });
    wings.instanceMatrix.needsUpdate = true;
  }
  flutter(0);
  return flutter;
}
