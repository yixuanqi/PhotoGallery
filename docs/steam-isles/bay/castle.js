import { createPaintedBrushTexture, makeStorybookMat } from '../story/paint.js';
import { group } from '../story/kit.js';

const sides = [-1, 1], pi = Math.PI;
const bark = 0x714028, oak = 0xad6333, ink = 0x4f2f24;
const cream = 0xffefd4, white = 0xfffae0, gold = 0xffbb3b;
const wheelRadius = .44;
const treadEdge = .4385, halfTread = .035;
const brush = createPaintedBrushTexture('#fffefd','#baa082','#ffffee');
const molds = new Map();

// Paint rigid parts into one indexed buffer, retaining the original toy's
// sponge texture. Only independent moving parts need separate meshes.
function mold(name, build) {
  if (molds.has(name)) return molds.get(name);
  const position = [], normal = [], color = [], uv = [], indices = [];
  function add(hex, g, x,y,z) {
    g.translate(x,y,z);
    const a = g.attributes, base = position.length / 3;
    const c = new THREE.Color(hex);
    position.push(...a.position.array);
    normal.push(...a.normal.array);
    uv.push(...a.uv.array);
    for (let i=0;i<a.position.count;i++) color.push(c.r,c.g,c.b);
    if (g.index) {
      for (const i of g.index.array) indices.push(base+i);
    } else {
      for (let i=0;i<a.position.count;i++) indices.push(base+i);
    }
    g.dispose();
  }
  const box = (c,x,y,z,w,h,d,roll=0,tilt=0) =>
    add(c,new THREE.BoxGeometry(w,h,d).rotateX(tilt).rotateZ(roll),x,y,z);
  const oval = (c,x,y,z,w,h,d,roll=0) =>
    add(c,new THREE.SphereGeometry(1,14,9).scale(w,h,d).rotateZ(roll),x,y,z);
  const post = (c,x,y,z,r,h,top=r,n=18) =>
    add(c,new THREE.CylinderGeometry(top,r,h,n),x,y,z);
  const disk = (c,x,y,z,r,h) =>
    add(c,new THREE.CylinderGeometry(r,r,h,28).rotateX(pi/2),x,y,z);
  build({add,box,oval,post,disk});
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  for (const [key,array] of Object.entries({position,normal,color,uv})) {
    geometry.setAttribute(key,new THREE.Float32BufferAttribute(array,key==='uv'?2:3));
  }
  molds.set(name,geometry);
  return geometry;
}

function wheels(parent, paint, across, train) {
  const geo = mold('wagon-wheel',({add,box})=>{
    function hub(c,r,w) {
      add(c,new THREE.CylinderGeometry(r,r,w,24).rotateZ(pi/2),0,0,0);
    }
    hub(0x533a32,.433,.33);
    hub(oak,.356,.37);
    hub(gold,.279,.391);
    hub(bark,.216,.407);
    hub(cream,.103,.416);
    // The orthographic camera sees the treads head-on. Alternating maple and
    // dark inset strips make the direction of travel readable on both banks.
    for (let i=0;i<16;i++) {
      const a = i*pi/8;
      const centre = treadEdge-.005;
      box(i%2 ? 0x946449 : 0xe19e43,0,centre*Math.cos(a),centre*Math.sin(a),.285,.01,2*halfTread,0,a);
    }
  });
  const hubs = train
    ? sides.flatMap(s=>[[s*.97,-1.07],[s*.97,0],[s*.97,1.07]])
    : [[-.87,1.23],[.87,1.23],[-.87,-1.23],[.87,-1.23],[-1.695,0],[1.695,0]];
  const batch = new THREE.InstancedMesh(geo,paint,hubs.length);
  // Local +Z follows the old patrols. Turn just the running gear for the
  // north/south patrols, keeping the coats of arms facing the player.
  if (across) batch.rotation.y = pi/2;
  batch.name = 'castle-wheels';
  batch.castShadow = batch.receiveShadow = true;
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(batch);
  const pose = new THREE.Object3D();
  let last;
  return distance=>{
    if (distance===last) return;
    last = distance;
    pose.rotation.x = distance/wheelRadius;
    // Only the bottom tread's outer corner touches the ground. Keep that
    // corner planted even at the halfway angle between adjacent strips.
    const pitch = pi/8;
    const a = Math.abs(pose.rotation.x - pitch*Math.round(pose.rotation.x/pitch));
    const height = treadEdge*Math.cos(a) + halfTread*Math.sin(a);
    for(let i=0;i<hubs.length;i++) {
      const [x,z] = hubs[i];
      pose.position.set(x,height,z);
      pose.updateMatrix();
      batch.setMatrixAt(i,pose.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
  };
}

function battlements({add,box,oval,post,disk}, duck, roof, shadow, trim, mastZ) {
  const plaster = duck ? 0xffedc6 : 0xffdc96;
  const frame = duck ? 0x8eb85b : 0xd38842;
  // The lower deck is circular even though the front of the gatehouse is flat.
  post(bark,0,.57,0,1.52,.26,1.62,24);
  post(oak,0,.774,0,1.66,.26,1.74,24);
  post(gold,0,.902,0,1.782,.102,1.782,24);
  post(frame,0,.983,0,1.765,.11,1.722,24);
  post(cream,0,1.068,0,1.736,.105,1.684,24);
  for(let i=-4;i<=4;i++) {
    const a = (i+.5)*pi/12;
    oval(cream,1.704*Math.sin(a),.769,1.704*Math.cos(a),.043,.042,.046);
  }
  // Entry arch with a double oak door, two handles and honey lights.
  box(plaster,0,1.472,.65,2.18,.8,1.29);
  box(frame,0,1.81,.72,2.18,.137,1.27);
  box(cream,0,1.913,.67,2.085,.101,1.32);
  function arch(c,x,y,z,r,h) {
    box(c,x,y-h/2,z,2*r,h,.081);
    disk(c,x,y,z,r,.08);
  }
  arch(white,0,1.448,1.323,.488,.39);
  arch(bark,0,1.448,1.368,.394,.383);
  arch(0xc67a42,0,1.445,1.413,.331,.372);
  box(bark,0,1.412,1.461,.032,.709,.033);
  box(oak,0,1.129,1.531,.987,.115,.31);
  box(cream,0,1.186,1.534,1.04,.071,.283);
  for (const s of sides) {
    disk(gold,s*.093,1.434,1.465,.047,.061);
    box(bark,s*.244,1.28,1.474,.154,.056,.036);
    box(bark,s*.244,1.592,1.474,.154,.056,.036);
    box(oak,s*.659,1.446,1.335,.075,.385,.086);
    oval(0xffba2f,s*.659,1.611,1.389,.112,.139,.089);
    oval(white,s*.659,1.635,1.451,.062,.082,.041);
  }

  // Duck house has a round fluted keep and a candy-striped pointed roof.
  // Bear house has a timber gable, broad blue eaves and a pair of chimneys.
  if (duck) {
    post(plaster,0,1.805,-.44,.979,1.49,.875);
    post(frame,0,2.241,-.44,.933,.13);
    post(white,0,2.414,-.44,1.013,.194,1.026);
    post(shadow,0,2.545,-.44,1.107,.14,1.074,24);
    post(roof,0,2.731,-.44,1.115,.296,.694,24);
    post(cream,0,2.891,-.44,.718,.094,.619,24);
    post(roof,0,3.121,-.44,.653,.403,.269,24);
    post(trim,0,3.357,-.44,.272,.172,.067,24);
    oval(oak,.486,3.068,-.231,.288,.133,.162,.51);
    for (let i=-2;i<=2;i++) {
      const a = i*.478;
      oval(gold,Math.sin(a)*.887,2.755,Math.cos(a)*.887-.44,.06,.076,.062);
    }
  } else {
    box(plaster,0,1.808,-.42,1.762,1.478,1.58);
    const gable = new THREE.Shape();
    gable.moveTo(-.881,0);
    gable.lineTo(.881,0);
    gable.lineTo(0,.826);
    gable.closePath();
    add(cream,new THREE.ExtrudeGeometry(gable,{depth:1.58,bevelEnabled:false}),0,2.524,-1.21);
    for (const s of sides) {
      box(bark,.509*s,2.918,-.415,1.558,.122,1.872,-s*.715);
      box(roof,.529*s,2.984,-.432,1.598,.17,2.02,-s*.715);
      box(trim,.563*s,3.013,.566,1.596,.103,.07,-s*.715);
      box(shadow,1.101*s,2.556,-.428,.137,.183,2.079);
      box(oak,.753*s,2.176,.385,.105,.717,.092);
      box(frame,.805*s,3.106,-.939,.287,.736,.331);
      box(cream,.805*s,3.433,-.939,.357,.152,.416);
      box(bark,.805*s,3.512,-.939,.23,.037,.265);
    }
    box(shadow,0,3.485,-.431,.284,.174,2.102);
    box(trim,0,3.567,-.431,.161,.061,2.133);
  }

  for (const s of sides) {
    const x = s*1.178, z = .516;
    const roofY = duck ? 2.022 : 2.186;
    post(frame,x,1.18,z,.446,.205);
    post(plaster,x,1.518,z,.416,1.002,.378);
    post(white,x,roofY-.171,z,.421,.269,.465);
    post(shadow,x,roofY-.024,z,.561,.101);
    post(roof,x,roofY+.237,z,.575,.448,.201);
    post(trim,x,roofY+.503,z,.244,.203,.089);
    oval(gold,x,roofY+.649,z,.087,.102,.087);
    arch(cream,x,1.622,z+.355,.189,.279);
    arch(bark,x,1.617,z+.398,.129,.217);
    arch(0x81c9ce,x,1.611,z+.44,.082,.161);
    box(gold,x,1.395,z+.479,.319,.07,.082);
    // Small crenellated towers flanking the rear of the keep.
    post(frame,x*.923,1.495,-.817,.35,.872);
    post(white,x*.923,1.949,-.817,.391,.173);
    post(trim,x*.923,2.031,-.817,.347,.06);
    for (let i=0;i<6;i++) {
      const a = i*pi/3;
      post(cream,x*.923+Math.sin(a)*.298,2.111,-.817+Math.cos(a)*.298,.102,.171,.108,8);
    }
  }
  post(bark,0,3.733,mastZ,.038,.879);
  oval(gold,0,4.18,mastZ,.089,.091,.09);
}

// A little locomotive with a vaulted cab, a carrot-orange boiler and
// a giant sprouting carrot lashed to the luggage rack.
function carrotTrain({add,box,oval,post,disk}, roof, shadow, trim, mastZ) {
  const brass = 0xffc558, carrot = 0xff882c;
  function barrel(c,x,y,r,w,end=r) {
    add(c,new THREE.CylinderGeometry(end,r,w,20).rotateZ(-pi/2),x,y,0);
  }
  box(bark,0,.62,0,3.13,.31,1.82);
  box(shadow,0,.838,0,3.25,.23,1.91);
  box(cream,0,.996,0,3.26,.102,1.87);
  for (const s of sides) {
    box(brass,0,.84,s*.96,2.91,.077,.056);
    box(roof,0,.455,s*1.195,2.19,.126,.056);
    for (let i=-1;i<=1;i++) disk(cream,1.07*i,.455,s*1.23,.085,.054);
    box(shadow,1.682,.753,s*.51,.179,.286,.485);
  }
  // The running boards sit inside the same round footprint as the keeps.
  barrel(carrot,.691,1.595,.715,1.61,.541);
  for (const x of [0,.82,1.42]) {
    const r = .75-x*.107;
    barrel(brass,x,1.595,r,.155);
    barrel(cream,x,1.595,r+.016,.072);
  }
  barrel(shadow,1.528,1.595,.512,.11);
  barrel(brass,1.619,1.595,.351,.09);
  barrel(white,1.684,1.595,.26,.12);
  post(shadow,1.075,2.193,0,.337,.22,.243);
  post(roof,1.075,2.547,0,.226,.553,.386);
  post(cream,1.075,2.812,0,.405,.118,.432);
  post(brass,1.075,2.924,0,.455,.143);
  post(ink,1.075,3.001,0,.336,.028);
  post(oak,.471,2.292,0,.168,.297);
  post(gold,.471,2.498,0,.274,.302,.098);
  oval(white,.471,2.667,0,.075,.075,.075);
  // Rose cab with a pair of portholes and a striped, curved roof.
  box(trim,-.79,1.823,0,1.42,1.59,1.733);
  box(roof,-.79,1.214,0,1.465,.393,1.776);
  for (const x of [-1.388,-.19]) box(cream,x,1.885,0,.124,1.298,1.791);
  for (const x of [-1.054,-.525]) {
    disk(cream,x,2.016,.885,.257,.104);
    disk(bark,x,2.016,.938,.206,.067);
    disk(0x78c3ce,x,2.016,.979,.163,.047);
  }
  box(shadow,-.775,2.558,0,1.72,.154,2.056);
  box(cream,-.775,2.643,0,1.755,.094,2.078);
  oval(roof,-.775,2.681,0,1.012,.419,1.131);
  for (const s of sides) oval(trim,-.775+s*.582,2.679,0,.084,.369,.979);
  // A tapered, brass-banded carrot. The leaves form a little three-way fan.
  barrel(carrot,-.822,3.218,.359,1.177,.069);
  oval(carrot,-1.382,3.218,0,.14,.355,.355);
  barrel(0xf66b27,-1.078,3.218,.313,.064);
  barrel(0xf66b27,-.728,3.218,.226,.059);
  oval(0x5baf58,-1.584,3.433,0,.129,.323,.119,.694);
  for (const s of sides) oval(0x93d957,-1.601,3.228,s*.179,.207,.092,.169);
  post(bark,0,3.439,mastZ,.038,1.47);
  oval(gold,0,4.18,mastZ,.089,.091,.09);
}

// A hollow pine trunk on wheels with a balcony, shingled cone and two
// lanterns. Each overlapping course is turned half a shingle from the last.
function pineHouse({box,oval,post,disk}, roof, shadow, trim, mastZ) {
  post(bark,0,.619,0,1.55,.274,1.685,24);
  post(roof,0,.803,0,1.741,.134,1.789,24);
  post(cream,0,.942,0,1.764,.164,1.694,24);
  post(oak,0,1.657,-.229,1.185,1.48,.931,16);
  for (const s of sides) {
    box(bark,s*1.074,1.399,-.221,1.262,.392,.388,s*.697);
    // Lamps on the branch ends, each with a cap of fresh pine needles.
    const x = 1.437*s;
    post(bark,x,1.836,-.185,.263,.202,.307);
    post(gold,x,2.12,-.185,.243,.484,.211);
    post(white,x,2.104,-.185,.247,.246,.223);
    post(shadow,x,2.377,-.185,.394,.088);
    post(roof,x,2.527,-.185,.402,.251,.141);
    oval(trim,x,2.68,-.185,.119,.135,.119);
    // Holly sprigs beside the steps and a small timber balustrade.
    oval(trim,s*1.243,1.198,.769,.171,.317,.243,-s*.481);
    oval(roof,s*1.056,1.216,.913,.21,.387,.2,s*.452);
    oval(0xef7049,s*1.239,1.251,1.007,.113,.117,.114);
    oval(0xffab46,s*1.098,1.185,1.122,.094,.096,.093);
    box(bark,s*.413,1.169,1.271,.08,.625,.091,0,-.648);
  }
  for (let i=0;i<3;i++) box(0xd58f4e,0,1.061+i*.154,1.478-i*.139,.914,.102,.239);
  post(bark,0,1.703,-.229,1.374,.181);
  post(gold,0,1.817,-.229,1.41,.072);
  post(cream,0,2.173,-.229,1.097,.689,.958);
  for (const s of sides) {
    const x = s*.899;
    disk(bark,x,2.06,.528,.292,.466);
    disk(gold,x,2.06,.785,.234,.092);
    disk(0x7cc4b3,x,2.06,.841,.186,.042);
    box(cream,x,2.06,.865,.05,.373,.042);
    box(cream,x,2.06,.865,.373,.05,.042);
  }
  post(shadow,0,2.536,-.229,1.381,.171,1.474);
  post(roof,0,2.675,-.229,1.485,.196,1.193);
  post(oak,0,3.14,-.229,1.175,1.082,.175);
  for (let i=0;i<3;i++) {
    const r = .991-.292*i;
    for (let j=0;j<10;j++) {
      const a = (j+.5*(i%2))*pi/5;
      oval(i%2 ? 0xd08340 : 0xc57536,r*Math.sin(a),2.809+.29*i,r*Math.cos(a)-.229,
        r*.353,.283,r*.364);
    }
  }
  oval(gold,0,3.669,-.229,.277,.187,.277);
  post(bark,0,3.738,mastZ,.043,.884);
  oval(gold,0,4.18,mastZ,.089,.091,.09);
}

function badge({disk,oval}, team, shadow) {
  const duck = team==='duck', rabbit = team==='rabbit', squirrel = team==='squirrel';
  disk(bark,0,0,0,.723,.129);
  disk(gold,0,0,.064,.702,.113);
  disk(cream,0,0,.118,.649,.079);
  disk(shadow,0,0,.165,.596,.038);
  const coat = duck ? 0xffd439 : rabbit ? white : squirrel ? 0xbd622f : 0xd68a4b;
  oval(coat,0,-.024,.214,.481,.412,.156);
  for (const s of sides) {
    if (duck) {
      oval(coat,s*.068,.36,.223,.067,.128,.045,-s*.61);
    } else if (rabbit) {
      oval(white,s*.192,.421,.219,.117,.314,.071,-s*.244);
      oval(0xff9da9,s*.192,.462,.284,.066,.206,.042,-s*.244);
    } else if (squirrel) {
      oval(coat,s*.318,.289,.221,.126,.231,.069,-s*.442);
      oval(0xffbd85,s*.318,.298,.287,.073,.142,.029,-s*.442);
      oval(cream,s*.183,-.131,.332,.236,.156,.046,s*.299);
      oval(bark,s*.113,.298,.337,.039,.094,.028,-s*.26);
    } else {
      oval(coat,s*.353,.27,.22,.148,.154,.066);
      oval(0xffbd92,s*.353,.27,.271,.094,.091,.028);
    }
    oval(duck ? 0xff9351 : 0xffb782,s*.297,-.115,.347,.086,.046,.027);
  }
  if (duck) {
    oval(0xdc5e26,0,-.151,.375,.196,.096,.047);
    oval(0xff992f,0,-.134,.404,.187,.079,.051);
  } else {
    oval(rabbit || squirrel ? cream : 0xffdfae,0,-.133,.374,.202,.145,.041);
    oval(rabbit ? 0xed7583 : ink,0,-.087,.423,.083,.052,.025);
    for (const s of sides) oval(bark,s*.027,-.167,.415,.041,.013,.009,s*.35);
  }
}

// Each roof has one animated assembly. Its clock follows the view, with a
// little extra energy from the wheels during patrols and bridge crossings.
function rooftop(team,house,piece) {
  if (team==='duck') {
    const sails = piece(house,'windmill',({box,disk})=>{
      for (let i=0;i<4;i++) {
        const a = i*pi/2;
        const blade = (color,r,w,h,z=0)=>box(color,r*Math.cos(a),r*Math.sin(a),z,w,h,.052,a);
        blade(bark,.434,.855,.086);
        blade(cream,.562,.624,.257,.044);
        blade(0xf26545,.754,.076,.261,.051);
      }
      disk(oak,0,0,.086,.196,.14);
      disk(gold,0,0,.175,.129,.069);
    });
    sails.position.set(.64,3.197,-.035);
    sails.rotation.x=-.72;
    return t=>{ sails.rotation.z=-.94*t; };
  }
  if (team==='bear') {
    const bee = piece(house,'honeybee',({oval})=>{
      oval(ink,0,0,0,.24,.193,.252);
      oval(0xffc022,0,0,.14,.228,.192,.177);
      oval(gold,0,0,-.162,.184,.151,.166);
      for (const s of sides) {
        oval(white,.206*s,.138,-.03,.192,.095,.115,.44*s);
        oval(ink,.092*s,.046,.302,.032,.046,.023);
      }
    });
    return t=>{
      const x = Math.sin(1.28*t);
      bee.position.set(1.277*x,3.964-.452*x*x+.088*Math.sin(8*t),.166+.4*Math.sin(2.56*t));
      bee.rotation.set(-.48,.669*Math.cos(1.28*t),.23*Math.sin(5*t));
    };
  }
  if (team==='rabbit') {
    const steam = piece(house,'steam',({oval})=>{
      oval(white,0,0,0,.192,.18,.174);
      oval(cream,.134,-.048,0,.144,.115,.127);
      oval(white,-.118,.04,.038,.152,.123,.138);
    },3);
    steam.castShadow = false;
    const pose = new THREE.Object3D();
    return t=>{
      for (let i=0;i<steam.count;i++) {
        const age = (.392*t+i/steam.count)%1;
        pose.position.set(1.075+.448*age*age,2.98+1.425*age,-.169*age);
        pose.scale.setScalar(Math.sin(pi*age));
        pose.rotation.z = age*2+i;
        pose.updateMatrix();
        steam.setMatrixAt(i,pose.matrix);
      }
      steam.instanceMatrix.needsUpdate = true;
    };
  }
  const sprig = piece(house,'acorn-bells',({oval,post})=>{
    for (const s of sides) {
      oval(0x94db54,.434*s,.219,0,.524,.148,.241,.362*s);
      oval(0x37af5c,.262*s,.114,.227,.292,.116,.201,.283*s);
      const x = .79*s;
      post(oak,x,.149,0,.027,.398);
      oval(gold,x,-.133,0,.147,.199,.151);
      oval(bark,x,-.016,0,.176,.091,.169);
      oval(cream,x,-.315,0,.064,.062,.061);
    }
  });
  sprig.position.set(0,3.668,-.229);
  return t=>{
    sprig.rotation.z=.186*Math.sin(2.51*t);
    sprig.rotation.y=.493*Math.sin(1.84*t);
  };
}

export function makeCastle(team) {
  const duck = team==='duck', rabbit = team==='rabbit', squirrel = team==='squirrel';
  const [roof,shadow,trim,mastZ,phase] = {
    duck:[0xef5341,0xb8332e,0xff9060,-.44,0],
    bear:[0x3689de,0x255da5,0x7bd2ed,-1.243,1.7],
    rabbit:[0xdb4789,0x9b356d,0xffa5b9,-.735,3.4],
    squirrel:[0x199868,0x18644d,0x91ce58,-.762,5.1],
  }[team];
  const paint = makeStorybookMat(brush);
  paint.vertexColors = true;
  const root = new THREE.Group();
  root.name = team+'-castle';
  const roll = wheels(root,paint,rabbit || squirrel,rabbit);
  const house = group(root);
  function piece(parent,name,build,count=0) {
    const geo = mold(team+'-'+name,build);
    const mesh = count ? new THREE.InstancedMesh(geo,paint,count) : new THREE.Mesh(geo,paint);
    if (count) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  piece(house,'keep',b=>{
    if (rabbit) carrotTrain(b,roof,shadow,trim,mastZ);
    else if (squirrel) pineHouse(b,roof,shadow,trim,mastZ);
    else battlements(b,duck,roof,shadow,trim,mastZ);
  });
  const crest = piece(house,'team-crest',b=>badge(b,team,shadow));
  if (rabbit) crest.position.set(.515,1.938,.865);
  else if (squirrel) crest.position.set(0,1.89,1.379);
  else crest.position.set(0,2.263,.994);
  const eyes = piece(crest,'crest-eyes',({oval})=>{
    for(const s of sides) {
      oval(ink,s*.18,0,.373,.055,.071,.031);
      oval(white,s*.18-.011,.023,.401,.017,.018,.011);
    }
  });
  eyes.position.y=.034;
  const flag = piece(house,'pennant',({add,oval})=>{
    const cloth = new THREE.Shape();
    cloth.moveTo(0,0);
    cloth.quadraticCurveTo(-.5,.154,-1.048,-.034);
    cloth.lineTo(-.812,-.222);
    cloth.lineTo(-1.048,-.469);
    cloth.quadraticCurveTo(-.51,-.291,0,-.421);
    cloth.closePath();
    add(roof,new THREE.ExtrudeGeometry(cloth,{depth:.051,bevelEnabled:false,curveSegments:7}),0,0,-.024);
    oval(white,-.362,-.149,0,.112,.113,.04);
  });
  flag.position.set(0,4.094,mastZ);

  const animateRoof = rooftop(team,house,piece);
  let previous, travel = 0;
  function update(fort,time,dt=0) {
    const distance = fort.distance ?? 0;
    const moving = previous===undefined || !dt ? 0 : Math.min(1,Math.abs(distance-previous)/dt);
    previous=distance;
    travel += moving*dt;
    animateRoof(time+travel+phase);
    root.position.set(fort.x,0,fort.z);
    roll(distance);
    const hit = Math.sin(pi*THREE.MathUtils.clamp((fort.hit || 0)/.2,0,1));
    const rhythm = time*2.18 + phase;
    const low = fort.hp < fort.maxHp*.3;
    paint.emissive.setRGB(.55*hit,.21*hit,.1*hit);
    house.position.y = .011*Math.sin(distance*8)*moving + .018*hit;
    house.rotation.z = .038*hit*(duck ? 1 : -1);
    crest.rotation.x = -.69+.047*Math.sin(rhythm);
    crest.rotation.z = .049*Math.sin(rhythm*.71)+.14*hit;
    eyes.scale.y = 1-.9*Math.max(hit,Math.max(0,Math.cos(rhythm+1.5))**88);
    flag.rotation.y = (duck ? 0 : pi)+.221*Math.sin(2.4*rhythm);
    flag.rotation.z = (low ? .19 : -.03)+.063*Math.sin(3.1*rhythm)+.14*hit;
    flag.rotation.x = -.241+.144*Math.sin(1.82*rhythm);
  }
  update({x:0,z:0,distance:0},0,0);
  return { root, update };
}
