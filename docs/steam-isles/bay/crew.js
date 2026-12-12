import { makeStorybookMat } from '../story/paint.js';
import { group } from '../story/kit.js';
import { part } from '../story/friends.js';
import { makeCarriage } from './carriage.js?v=0.5.0';
import { models } from './expedition.js?v=0.5.0';

const sides = [-1, 1], ink = 0x39251d, cream = 0xfff5d8, lemon = 0xffdd58;
const leather = 0x8d4930;
const shapes = new Map();

// The friends' oval baker keeps cheeks, highlights, scarves and ear patches in
// one buffer per joint. Geometries are reused, hit tint belongs to one rider.
function riderMesh(parent, name, material, draw) {
  let mesh;
  if (!shapes.has(name)) {
    mesh = part(parent,0,0,0,oval => {
      draw((color,x,y,z,w,h,d,tilt=0,n=10,yaw=0) =>
        oval(color,x,y,z,w,h,d,tilt,Math.min(18,n),yaw));
    });
    shapes.set(name, mesh.geometry);
  } else {
    mesh = new THREE.Mesh(shapes.get(name),material);
    parent.add(mesh);
  }
  mesh.name = name;
  mesh.castShadow = true;
  mesh.material = material;
  return mesh;
}

function pilot(top, team, index, paint, ribbon) {
  const duck = team === 'duck';
  const fur = duck ? 0xffd436 : 0xbb703b;
  const lower = duck ? 0xffe66e : 0xffdc9a;
  const sitter = group(top,-.155,.8,0);
  const chest = riderMesh(sitter,team+'-scarf',paint,oval=>{
    oval(fur,0,.146,0,.405,.35,.369,0,18);
    oval(lower,0,.103,.165,.316,.259,.239,0,14);
    for (const s of sides) {
      oval(duck ? lemon : fur, s*.359,.147,.155,.139,.205,.151,-s*.44,14);
      if (!duck) oval(0xf6b077,s*.397,.073,.277,.075,.062,.042);
    }
    oval(ribbon,0,.322,0,.458,.107,.437,0,22);
    oval(ribbon,-.278,.31,-.298,.126,.102,.113);
    oval(ribbon,-.32,.201,.283,.1,.214,.08,-.452);
    oval(0xffcf43,-.277,.252,.351,.066,.063,.047);
  });
  const tie = riderMesh(chest,team+'-tie',paint,oval=>{
    oval(ribbon,-.041,0,-.227,.115,.058,.327,.15,14,.17);
    oval(ribbon,.096,.002,-.161,.086,.052,.29,-.11,14,-.42);
  });
  tie.position.set(-.279,.31,-.277);

  const head = riderMesh(chest,team+'-face-'+index,paint,oval=>{
    oval(fur,0,0,0,.526,.469,.462,0,24);
    for (const s of sides) {
      oval(fur,.207*s,-.119,.068,.309,.268,.349,0,16);
      oval(duck ? 0xff9250 : 0xff9670,.329*s,-.081,.383,.094,.046,.028,0,12,.46*s);
    }
    if (duck) {
      oval(0xe85d23,0,-.116,.513,.186,.068,.15,0,16);
      oval(0xff8726,0,-.056,.524,.213,.069,.162,0,18);
      // A soft pilot cap and dangling ear flaps from the little meadow duck.
      oval(leather,0,.247,-.067,.512,.272,.456,0,20);
      oval(0xb97340,0,.267,-.061,.48,.264,.446,0,20);
      oval(0xe9a65f,0,.262,-.052,.107,.277,.45,0,18);
      for (const s of sides) {
        oval(leather,s*.463,.126,-.068,.087,.189,.168,.17*s);
        oval(0xffc450,s*.537,.093,-.017,.033,.077,.073);
      }
      oval(cream,0,.32,.384,.099,.099,.04);
      oval(ribbon,0,.327,.42,.052,.055,.022);
    } else {
      for (const s of sides) {
        oval(fur,s*.387,.334,-.066,.189,.187,.151,0,16);
        oval(0xffb472,s*.398,.342,.037,.116,.11,.045);
        oval(lower,s*.057,-.11,.436,.128,.103,.071);
        oval(0x754131,s*.032,-.128,.506,.041,.011,.012,.4*s,8);
      }
      oval(ink,0,-.071,.509,.076,.051,.046);
      // The glasses sit on the forehead, leaving both eyes visible at rest.
      oval(0x754026,0,.202,-.016,.507,.076,.438,0,20);
      oval(0xffc455,0,.271,.369,.107,.037,.044);
      for(const s of sides) {
        oval(leather,.188*s,.287,.335,.183,.164,.098,-s*.14,16,.4*s);
        oval(0xffc951,.196*s,.295,.363,.166,.152,.091,-s*.14,16,.4*s);
        oval(0x325474,.207*s,.305,.387,.14,.127,.087,-s*.14,16,.4*s);
        oval(0x62c2d6,.212*s,.314,.403,.12,.101,.079,-s*.14,16,.4*s);
        oval(0xe0fff9,.214*s-.032,.353,.471,.047,.024,.021,.58,10);
      }
    }
    // Teammates carry a tiny blossom or a pair of sprouting leaves.
    if (index === 1) {
      for (let i=0;i<5;i++) {
        const a = i*Math.PI*.4;
        oval(cream,-.373+.078*Math.cos(a),.295+.078*Math.sin(a),.224,.073,.045,.04,a);
      }
      oval(0xffa42b,-.373,.295,.26,.066,.064,.044);
    }
    if (index === 2) {
      const h = duck ? .534 : .475;
      oval(0x65af50,-.074,h,0,.132,.056,.066,-.49);
      oval(0x92cf5b,.076,h,.018,.118,.055,.051,.51);
    }
  });
  const eyes = riderMesh(head,'pilot-eyes',paint,oval=>{
    for (const s of sides) {
      oval(ink,s*.202,0,.429,.059,.077,.057);
      oval(0xfffbea,s*.202-.013,.031,.474,.02,.02,.019,0,8);
    }
  });
  eyes.position.y = .013;
  return (t,motion,kick,hit)=>{
    const cycle = t*2.9+index*1.8;
    const bounce = Math.abs(Math.sin(t*10))*.044*motion + .023*Math.sin(cycle);
    sitter.position.y = .8+bounce+.125*hit;
    sitter.rotation.y = Math.PI/2+(duck ? -.17 : .17)+.125*Math.sin(cycle*.61);
    head.position.set(0,.766+.046*kick,.026);
    head.rotation.x = -.239+.056*Math.sin(cycle)-.14*kick+.15*hit;
    head.rotation.y = .12*Math.sin(cycle*.76);
    head.rotation.z = .068*Math.cos(cycle)+.132*hit;
    tie.rotation.x = .18+motion*.31+.17*Math.sin(t*8+index);
    const blink = Math.max(0,Math.cos(cycle*.75+2.27))**113;
    eyes.scale.y = 1-.9*Math.max(blink,hit);
  };
}

// Actor yaw and aim are absolute world bearings, positive from +X toward +Z.
export function makeRider(team, index=0) {
  const root = new THREE.Group();
  root.name = team+'-rider-'+index;
  const duck = team==='duck';
  const ribbon = duck ? 0xe54b39 : 0x388dda;
  const paint = makeStorybookMat(0xffffff,true);
  paint.vertexColors = true;
  const coach = makeCarriage(root,duck,paint,ribbon);
  const ride = pilot(coach.top,team,index,paint,ribbon);
  function update(a,time,delta) {
    const motion = Math.min(1,Math.abs(a.speed ?? 0)/4);
    const hit = Math.sin(Math.PI*THREE.MathUtils.clamp((a.hit ?? 0)/.2,0,1));
    const elapsed = models[a.model ?? 'standard'].delay - (a.shot ?? 0);
    const kick = Math.sin(Math.PI*THREE.MathUtils.clamp(elapsed/.21,0,1));
    paint.emissive.setRGB(.55*hit,.18*hit,.12*hit);
    coach.move(a,time,motion,kick,hit);
    ride(time,motion,kick,hit);
  }
  update({x:0,z:0,yaw:0,aim:0,distance:0,speed:0,hit:0,shot:0},0,0);
  return { root, update };
}
