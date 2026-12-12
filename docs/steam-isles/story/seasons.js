// The title and the match share this scenery. Materials are local to each
// stage so switching seasons cannot tint the actors or the original Bay.
import { add, color, mat as base } from './kit.js';
import { seed, createPaintedBrushTexture, makeStorybookMat } from './paint.js';

const circle = Math.PI*2;
const painted = (...colors) => makeStorybookMat(createPaintedBrushTexture(...colors));

export function makeSeason(id) {
  if (id!=='snow' && id!=='orchard') return null;
  const snow = id==='snow';
  const white = color(0xe1f1ff), ice = color(0x7badd5), fir = color(0x398b90);
  const gold = color(0xeaa53f), amber = color(0xd87336);
  const apple = color(0xd84332), leaf = color(0x50833c);
  const mat = snow ? {
    ...base, meadowGrass:painted('#9bc1ee','#7792da','#f2ffff'),
    river:painted('#4987b5','#44639a','#95d8ef'), sand:ice,
    lime:color(0xafd6f4), treeFoliage1:color(0x8aafe1), treeFoliage2:white,
    treeFoliageSakura:fir, leaf:fir, pine:color(0x3e6387), teal:ice,
    pond:ice, stairStone:white, stairMoss:ice,
  } : {
    ...base, meadowGrass:painted('#dba14f','#c77133','#ffdd8a'),
    river:painted('#6ab8ac','#498f99','#ffd684'), sand:color(0xf1bb69),
    lime:color(0xe9b752), treeFoliage1:amber, treeFoliage2:color(0xc3873f),
    treeFoliageSakura:gold, leaf, pine:color(0x7d6c46), teal:color(0x9b975f),
  };

  function fruit(parent,x,y,z,r,tint) {
    add(parent,'oval',tint,x,y,z,r,r*.94,r);
    add(parent,'bud',base.bright,x-r*.47,y+r*.54,z+r*.62,r*.18,r*.23,r*.09,-.61);
    add(parent,'bud',leaf,x+r*.24,y+r*.93,z,r*.59,r*.19,r*.35,.53);
  }

  function crown(parent,x,y,z,s,tone) {
    if (snow) {
      for (const [baseY,r,h] of [[.58,1.31,1.67],[1.36,1.05,1.5],[2.09,.79,1.47]]) {
        add(parent,'cone',fir,x,y+(baseY+h/2)*s,z,r*s,h*s,r*s);
        add(parent,'cone',white,x,y+(baseY+h/2+.18)*s,z,r*s*.98,h*s*.98,r*s*.98);
      }
      return;
    }
    for (const [dx,dy,dz] of [[-.97,1.68,.56],[-.43,2.22,.96],[.76,1.63,.95],
      [.35,2.64,.65],[-.1,1.49,1.21],[1.28,1.96,.45]])
      fruit(parent,x+dx*s,y+dy*s,z+dz*s,.235*s,tone===amber ? base.accentYellow : apple);
  }

  // Each basket uses a full-width bottom hoop and each snowman a snowbank.
  // Both remain inside the collision circle, including the smaller props.
  function basket(parent,x,z,r) {
    const h = Math.min(r,1.46);
    add(parent,'post',base.brown,x,h*.36,z,.91*r,.72*h,.91*r);
    for (let k=0;k<18;k++) {
      const a = circle*k/18;
      add(parent,'box',k%3 ? base.boards : base.woodWarm,
        x+.89*r*Math.sin(a),.37*h,z+.89*r*Math.cos(a),.28*r,.73*h,.12*r,0,0,a);
    }
    for (const y of [.085,.25,.635]) {
      const radius = y===.085 ? r : .98*r;
      add(parent,'post',base.brown,x,y*h,z,radius,h*.11,radius);
    }
    add(parent,'post',base.sand,x,.713*h,z,.958*r,.068*h,.958*r);
    for (let k=0;k<7;k++) {
      const a = circle*k/7;
      fruit(parent,x+.58*r*Math.sin(a),h*.79,z+.58*r*Math.cos(a),r*.29,k%2 ? apple : base.accentYellow);
    }
    fruit(parent,x-.14*r,h*.9,z,r*.35,apple);
    fruit(parent,x+.27*r,h*.955,z-.22*r,r*.27,base.accentYellow);
  }
  function snowman(parent,x,z,r) {
    const s=Math.min(1.13,r*.91);
    const scarf=x*z>0 ? apple : fir;
    add(parent,'post',ice,x,.13,z,r,.26,r);
    add(parent,'oval',white,x,.26,z,r,.38,r);
    add(parent,'oval',white,x,.79*s,z,.69*s,.63*s,.69*s);
    add(parent,'oval',scarf,x,1.13*s,z,.56*s,.16*s,.55*s);
    add(parent,'oval',scarf,x+.31*s,.93*s,z+.52*s,.107*s,.32*s,.086*s,.29);
    add(parent,'oval',white,x,1.47*s,z,.54*s,.49*s,.54*s);
    add(parent,'oval',scarf,x,1.84*s,z-.13*s,.464*s,.287*s,.417*s);
    add(parent,'oval',white,x+.08*s,2.143*s,z-.12*s,.128*s,.12*s,.123*s);
    for (const side of [-1,1]) {
      add(parent,'bud',base.wheelRubber,x+side*.186*s,1.636*s,z+.47*s,.057*s,.072*s,.057*s);
      add(parent,'bud',base.blush,x+side*.326*s,1.497*s,z+.404*s,.085*s,.051*s,.053*s);
      add(parent,'post',base.brown,x+side*.76*s,.91*s,z,.036*s,.51*s,.036*s,-side*.98);
      add(parent,'bud',scarf,x+side*.919*s,1.03*s,z,.155*s,.157*s,.124*s);
    }
    add(parent,'cone',base.duckBeak,x,1.536*s,z+.601*s,.094*s,.292*s,.094*s,0,1.29);
  }

  // One draw call for drifting leaves or snow. Seeded phases allow paused
  // games to stay still and moving flakes to fade at the ground and ceiling.
  function weather(scene) {
    const rnd=seed(snow ? 704 : 1001), count=snow ? 112 : 34;
    const geometry=new THREE.SphereGeometry(1,6,4);
    const mesh=new THREE.InstancedMesh(geometry,base.bright.clone(),count);
    mesh.material.color.setHex(0xffffff);
    const layout=Array.from({length:count},(_,i)=>{
      mesh.setColorAt(i,new THREE.Color(snow ? 0xe6faff : i%3 ? 0xffbc43 : 0xd9612c));
      return {x:40*rnd()-20,z:30*rnd()-17,phase:rnd(),rate:.078+rnd()*.069};
    });
    const pose=new THREE.Object3D();
    scene.add(mesh);
    return t=>{
      for (let i=0;i<count;i++) {
        const p=layout[i], u=(p.phase+t*p.rate)%1, a=t*(snow ? .89 : 2.18)+i;
        const k=Math.min(1,u*8,(1-u)*8);
        pose.position.set(p.x+.69*Math.cos(a)+u*1.4, .1+6*(1-u), p.z+.48*Math.sin(a));
        pose.rotation.set(a*.53,0,a);
        if(snow) pose.scale.setScalar(.049*k);
        else pose.scale.set(.158*k,.066*k,.035*k);
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    };
  }
  return { mat, crown, weather, obstacle:snow ? snowman : basket };
}
