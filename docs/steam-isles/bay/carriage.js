// Reuse the original storybook curves and paint. Each rigid assembly gets one
// draw call, including the two tracks, whose moving links share a single mold.
import { deckGeometry, hullGeometry, treadPath } from '../story/tank.js';
import { MATERIALS, createPaintedBrushTexture, makeStorybookMat } from '../story/paint.js';
import { group } from '../story/kit.js';

const scale = .625, halfTrack = 1.14, sides = [-1, 1];
const honey = 0xffbd45, cream = 0xffefd0, leather = 0x83472a;
const lagoon = 0x208c87, mint = 0x6be4bd, copper = 0xc9703a, chestnut = 0x904729;
const liveries = {
  duck: {finish:MATERIALS.hullSage,trim:0x82ad64},
  bear: {finish:makeStorybookMat(createPaintedBrushTexture('#c47b43','#a9643c','#ecac59')),trim:honey},
  rabbit: {finish:makeStorybookMat(createPaintedBrushTexture('#ef8eb0','#cf598e','#ffd5dd')),trim:0xc34487},
  squirrel: {finish:makeStorybookMat(createPaintedBrushTexture('#359970','#187259','#9cd577')),trim:0x138561},
};
const enamel = MATERIALS.hullCream.clone();
enamel.vertexColors = true;
const cache = new Map();

function assembly(key, recipe) {
  if (cache.has(key)) return cache.get(key);
  const position = [], normal = [], color = [], uv = [], indices = [];
  function add(hex, geometry, x, y, z) {
    const start = position.length / 3;
    const c = new THREE.Color(hex);
    geometry.translate(x, y, z);
    const a = geometry.attributes;
    position.push(...a.position.array);
    normal.push(...a.normal.array);
    uv.push(...a.uv.array);
    for (let i = 0; i < a.position.count; i++) color.push(c.r, c.g, c.b);
    if (geometry.index) {
      for (const i of geometry.index.array) indices.push(start + i);
    } else {
      for (let i = 0; i < a.position.count; i++) indices.push(start + i);
    }
    geometry.dispose();
  }
  const box = (c,x,y,z,w,h,d,angle=0) => add(c, new THREE.BoxGeometry(w,h,d).rotateZ(angle), x,y,z);
  const oval = (c,x,y,z,w,h,d) => add(c, new THREE.SphereGeometry(1,12,8).scale(w,h,d), x,y,z);
  function disk(c,x,y,z,r,h,axis='y',top=r,n=16) {
    const g = new THREE.CylinderGeometry(top,r,h,n);
    if (axis==='z') g.rotateX(Math.PI/2);
    if (axis==='x') g.rotateZ(-Math.PI/2);
    add(c,g,x,y,z);
  }
  recipe({add,box,disk,oval});
  const result = new THREE.BufferGeometry();
  result.setIndex(indices);
  for (const [name, values] of Object.entries({position,normal,color,uv})) {
    result.setAttribute(name, new THREE.Float32BufferAttribute(values, name==='uv' ? 2 : 3));
  }
  cache.set(key,result);
  return result;
}

function attach(parent, name, geometry, material, count=0) {
  const mesh = count ? new THREE.InstancedMesh(geometry,material,count) : new THREE.Mesh(geometry,material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  if (count) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(mesh);
  return mesh;
}

const wheels = [
  ...[-1.38, -.83, -.28, .28, .83, 1.38].map(x => [x,.387,.31]),
  [2.08,.72,.29], [-2.06,.76,.33]
];
const {path,length} = treadPath();
const links = 44, spacing = length/links;

function roll(root, paint) {
  const wheel = attach(root,'wheel-hub',assembly('wheel',({disk,box})=>{
    disk(0x4d4036,0,0,0,1,.37,'z');
    disk(0xe9a536,0,0,0,.67,.39,'z',.67,12);
    box(cream,0,0,0,1.03,.24,.406);
    disk(leather,0,0,0,.19,.415,'z',.19,8);
  }),paint,2*wheels.length);
  const shoe = attach(root,'track-shoe',assembly('shoe',({box})=>{
    box(0x5b4033,0,0,0,.19,.042,.48);
    box(honey,0,-.034,0,.055,.038,.44);
  }),paint,links*2);
  const pose = new THREE.Object3D();
  function place(mesh,i,x,y,z,angle,r=1) {
    pose.position.set(x,y,z);
    pose.rotation.z = angle;
    pose.scale.set(r,r,1);
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
  }
  let lastYaw, lastDistance, turn=0;
  return (distance,yaw) => {
    if (lastDistance===distance && lastYaw===yaw) return;
    if (lastYaw!==undefined) {
      const delta = yaw-lastYaw;
      turn += Math.atan2(Math.sin(delta),Math.cos(delta));
    }
    lastDistance = distance;
    lastYaw = yaw;
    for (let side=0;side<2;side++) {
      const z = sides[side]*halfTrack;
      // Convert world travel back to artwork units before adding the local
      // displacement caused by pivoting. Ground links move opposite the hull.
      const travel = distance/scale + turn*z;
      for (let i=0;i<wheels.length;i++) {
        const [x,y,r] = wheels[i];
        place(wheel,side*wheels.length+i,x,y,z,-travel/r,r);
      }
      const phase = ((-travel%spacing)+spacing)%spacing;
      let segment = 0;
      for (let i=0;i<links;i++) {
        const s = Math.min(length,phase+i*spacing);
        while (path[segment+1].at<s) segment++;
        const a=path[segment], b=path[segment+1];
        const u=(s-a.at)/(b.at-a.at);
        // At the two slope breaks, support the corner of the whole plate.
        const sin=Math.abs(Math.sin(a.angle)), cos=Math.abs(Math.cos(a.angle));
        const floor=Math.max(.095*sin+.021*cos,.0275*sin+.053*cos);
        const y=Math.max(floor,a.y+u*(b.y-a.y));
        place(shoe,links*side+i,a.x+u*(b.x-a.x),y,z,a.angle);
      }
    }
    shoe.instanceMatrix.needsUpdate = wheel.instanceMatrix.needsUpdate = true;
  };
}

// Each model uses the same running gear and steering joints. Swap only the
// baked geometry so the replay's tinted materials stay on their original meshes.
function boards(model) {
  return assembly(model+'-deck',({add,box})=>{
    const color = model==='swift' ? lagoon : model==='heavy' ? chestnut : 0xffffff;
    for (const s of sides) add(color,deckGeometry().scale(1,1,.86),0,1.25,s*1.16);
    box(color,0,1.345,0,3,.075,1.58);
  });
}

function swiftKit({add,oval,disk},ribbon) {
  for (const s of sides) {
    const z=s*halfTrack;
    // The wing sweeps back and up from its roundel. Cut the scallops into
    // the outline to keep each feather clear even from high above the field.
    const shape = new THREE.Shape();
    shape.moveTo(0,0);
    shape.quadraticCurveTo(-.18,-s*.47,-.89,-s*.46);
    shape.quadraticCurveTo(-1.93,-s*.44,-2.81,-s*.535);
    shape.quadraticCurveTo(-2.71,-s*.27,-1.73,-s*.15);
    shape.lineTo(-2.43,-s*.11);
    shape.quadraticCurveTo(-2.15,s*.14,-1.41,s*.15);
    shape.lineTo(-1.91,s*.21);
    shape.quadraticCurveTo(-1.62,s*.46,-.68,s*.33);
    shape.quadraticCurveTo(-.08,s*.28,0,0);
    const wing = new THREE.ExtrudeGeometry(shape,{depth:.053,curveSegments:5,
      bevelThickness:.02,bevelSize:.018,bevelSegments:2});
    add(0xfff8df,wing.rotateX(-Math.PI/2).rotateZ(-.062),.84,1.393,z);
    oval(mint,.28,1.502,z,.53,.095,.22);
    disk(honey,.807,1.49,z,.246,.125);
    disk(ribbon,.807,1.565,z,.189,.052);
    disk(cream,.807,1.599,z,.075,.021);
    for (const x of [1.4,1.77]) {
      add(ribbon,new THREE.BoxGeometry(.155,.033,.763).rotateY(-s*.5),x,1.38,z);
    }
    oval(mint,-1.68,1.394,s*.435,.48,.186,.242);
    disk(cream,-2.035,1.4,s*.435,.139,.119,'x');
  }
  oval(lagoon,1.46,1.359,0,.757,.186,.75);
  oval(cream,1.663,1.515,0,.388,.057,.102);
}

function shellKit({box,oval,disk},ribbon) {
  for (const s of sides) {
    const z=s*halfTrack;
    // The rounded shell is broken into three lobes by broad brass seams.
    for (let i=-1;i<=1;i++) {
      const x=i*1.43;
      oval(i ? copper : ribbon,x,1.36,z,.83,.25,.477);
      for (const d of [-1,1]) oval(honey,x+d*.349,1.58,z,.078,.055,.078);
    }
    for (const x of [-.717,.717]) oval(honey,x,1.395,z,.132,.237,.482);
    // A little team rosette centred on the outside of the shell.
    disk(honey,0,1.38,s*1.426,.264,.25,'z');
    disk(ribbon,0,1.38,s*1.554,.199,.046,'z');
    disk(cream,0,1.38,s*1.582,.079,.032,'z');
    box(honey,0,1.24,s*1.49,4.17,.097,.102);
    oval(copper,-1.57,1.33,s*.344,.65,.31,.38);
    box(honey,-1.57,1.573,s*.344,.152,.112,.51);
  }
  oval(chestnut,1.559,1.313,0,.682,.34,.813);
  disk(honey,2.144,1.248,0,.339,.175,'x');
  disk(ribbon,2.245,1.248,0,.251,.088,'x');
  disk(cream,2.299,1.248,0,.113,.032,'x');
}

export function makeCarriage(root, team, paint, ribbon) {
  const {finish,trim} = liveries[team];
  root.scale.setScalar(scale);
  const tracks = roll(root,paint);
  const body = group(root);
  attach(body,'soft-hull',assembly('hull',({add})=>add(0xffffff,hullGeometry(),0,.8,0)),finish);
  const deck = attach(body,'cream-boards',boards('standard'),enamel);
  const luggage = model=>assembly(team+'-'+model+'-kit',parts=>{
    const {box,oval,disk} = parts;
    const edge = model==='heavy' ? copper : model==='swift' ? mint : trim;
    for (const s of sides) {
      const z=s*halfTrack;
      box(edge,0,1.192,z,4.28,.11,.67);
      box(0x704731,0,.79,z*.85,3.91,.26,.18);
      for (let i=-1;i<=1;i++) disk(honey,i*1.05,.94,z,.12,.265,'z');
      disk(ribbon,2.225,1.179,z,.174,.11,'x');
      oval(honey,2.105,1.128,s*.57,.167,.173,.177);
      oval(0xfff4bc,2.212,1.141,s*.57,.113,.119,.115);
      if (model==='standard') {
        box(trim,1.67,1.37,z,.21,.015,.79);
        box(trim,1.898,1.37,z,.079,.015,.79);
      }
    }
    if (model==='swift') return swiftKit(parts,ribbon);
    if (model==='heavy') return shellKit(parts,ribbon);
    // The crate, strapped bedroll and little brass stack sit low enough for
    // the bubble wand to swing freely over the back of the carriage.
    box(0xb97a43,-1.60,1.50,.215,.52,.345,.82);
    for (const s of sides) {
      box(leather,-1.60,1.505,.215+s*.286,.545,.363,.065);
      box(0xf9c764,-1.60,1.688,.215+s*.286,.10,.027,.094);
    }
    disk(ribbon,-1.996,1.352,0,.138,1.19,'z');
    for (const s of sides) disk(leather,-1.996,1.352,s*.376,.146,.065,'z');
    disk(honey,-1.772,1.435,-.533,.105,.415);
    disk(0xffdb74,-1.772,1.636,-.533,.132,.087);
    disk(leather,-1.772,1.684,-.533,.091,.013);
  });
  const kit = attach(body,'travel-kit',luggage('standard'),paint);

  const top = group(body,0,1.404,0);
  top.name = 'turntable';
  const dome = attach(top,'round-dome',assembly('dome',({add})=>{
    add(0xffffff,new THREE.SphereGeometry(1,22,14).scale(.97,.59,.87),0,.174,0);
  }),finish);
  const rim = model=>assembly(team+'-'+model+'-rim',({disk,oval})=>{
    disk(cream,0,.135,0,.996,.153,'y',.966);
    if (model==='swift') {
      oval(mint,0,.197,0,.963,.55,.83);
      disk(lagoon,0,.228,0,.969,.082);
      for (const s of sides) oval(cream,-.25,.472,s*.642,.342,.068,.107);
    } else if (model==='heavy') {
      oval(copper,0,.213,0,.994,.565,.906);
      disk(chestnut,0,.273,0,1.03,.313,'y',.958);
      disk(honey,0,.213,0,1.046,.087);
      disk(honey,0,.427,0,.977,.071);
      for (let i=0;i<10;i++) {
        const a = i*Math.PI/5;
        oval(honey,.993*Math.cos(a),.322,.993*Math.sin(a),.068,.068,.068);
      }
    } else disk(trim,0,.218,0,.969,.046);
    disk(leather,-.16,.716,0,.487,.124,'y',.453);
    disk(honey,-.16,.774,0,.46,.062);
    const badge = model==='heavy' ? .932 : .761;
    for(const s of sides) {
      oval(ribbon,.02,.421,s*badge,.147,.145,.077);
      oval(cream,.02,.421,s*(badge+.056),.068,.069,.03);
    }
  });
  const hatch = attach(top,'hatch',rim('standard'),paint);
  const wandShape = model=>assembly(team+'-'+model+'-wand',({add,disk})=>{
    disk(honey,0,0,0,.242,.585,'z');
    if (model==='heavy') {
      disk(copper,.91,0,0,.212,1.67,'x',.146);
      for (const x of [.426,.86,1.326]) disk(honey,x,0,0,.246-x*.044,.10,'x');
    } else {
      disk(cream,.92,0,0,.153,1.7,'x',.116);
      disk(honey,.37,0,0,.157,.07,'x');
      if (model==='swift') disk(lagoon,1.416,0,0,.139,.218,'x');
    }
    disk(ribbon,1.793,0,0,.146,.311,'x',.224);
    add(ribbon,new THREE.TorusGeometry(.204,.036,6,18).rotateY(Math.PI/2),1.949,0,0);
    disk(0x81d2ce,1.951,0,0,.177,.012,'x');
  });
  const wand = attach(top,'bubble-wand',wandShape('standard'),paint);
  wand.rotation.z = .097;
  const pole = attach(top,'team-flag',assembly(team+'-flag',({add,disk,oval})=>{
    disk(leather,0,.75,0,.029,1.5,'y',.022);
    oval(honey,0,1.5,0,.065,.064,.064);
    const cloth = new THREE.Shape();
    cloth.moveTo(0,.895);
    cloth.quadraticCurveTo(-.42,1.05,-.86,1.05);
    cloth.lineTo(0,1.422);
    cloth.closePath();
    add(ribbon,new THREE.ExtrudeGeometry(cloth,{depth:.046,bevelEnabled:false,curveSegments:5}),0,0,-.023);
    oval(cream,-.215,1.146,0,.09,.09,.035);
  }),paint);
  pole.position.set(-.684,.445,team==='duck' ? .44 : -.44);
  let model = 'standard';
  return {
    top,
    move(a,t,motion,kick,hit) {
      const next = a.model==='swift' || a.model==='heavy' ? a.model : 'standard';
      if (next!==model) {
        model = next;
        deck.geometry = boards(model);
        kit.geometry = luggage(model);
        dome.visible = model==='standard';
        hatch.geometry = rim(model);
        wand.geometry = wandShape(model);
      }
      root.position.set(a.x,0,a.z);
      root.rotation.y = -a.yaw;
      tracks(a.distance ?? 0,root.rotation.y);
      top.rotation.y = a.yaw-(a.aim ?? a.yaw);
      wand.position.set(.716-.18*kick,.42,0);
      body.position.y = .015*motion*Math.sin(t*15)+.04*hit;
      pole.rotation.z = (.035+.061*motion)*Math.sin(t*12)+motion*.14;
      pole.rotation.x = .11*Math.cos(t*8);
    }
  };
}
