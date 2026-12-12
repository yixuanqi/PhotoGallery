import {group} from './kit.js';
import {part} from './friends.js';
import {deckHeight} from '../bay/tides.js?v=0.13.0';
import {ferryHeight} from '../bay/ferry.js?v=0.13.0';
import {packTypes} from '../bay/packs.js?v=0.13.0';

const {PI,sin,cos}=Math, tau=2*PI;
const paper='#fffadc', ink='#6b391d';
const emblems={
  speed:'M40 40H53L72 64 53 88H40L56 64ZM62 40H76L95 64 76 88H62L79 64Z',
  rapid:'M67 30L39 68H59L51 98 90 53H69L80 30Z',
  power:'M60 33Q64 56 88 63Q65 70 60 96Q55 70 33 63Q55 56 60 33ZM84 36L87 43 94 46 87 49 84 56 81 49 74 46 81 43Z',
  shield:'M37 42H48V50H57V42H71V50H80V42H91V60L85 65V87H70V77A6 6 0 0 0 58 77V87H43V65L37 60Z',
};

function paint(draw,glaze=false) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=128;
  draw(tile.getContext('2d'));
  return new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(tile),transparent:glaze,depthWrite:!glaze,fog:false,
  });
}

function face(kind) {
  return paint(c=>{
    for (const [r,color] of [[64,ink],[61,'#ffca52'],[54,paper],[49,packTypes[kind].color]]) {
      c.beginPath();
      c.fillStyle=color;
      c.arc(64,64,r,0,tau);
      c.fill();
    }
    c.lineCap=c.lineJoin='round';
    for (const a of [1.1,4.3]) {
      c.beginPath();
      c.arc(64,64,42,a-.35,a+.4);
      c.strokeStyle='#fff9ca80';
      c.lineWidth=4;
      c.stroke();
    }
    const emblem=new Path2D(emblems[kind]);
    c.fillStyle=paper;
    c.strokeStyle='#783e28c0';
    c.lineWidth=5;
    c.stroke(emblem);
    c.fill(emblem);
  });
}

function trail(color) {
  return paint(c=>{
    c.lineCap='round';
    c.translate(64,64);
    for (let i=0;i<3;i++) {
      c.rotate(tau/3);
      c.beginPath();
      c.arc(0,0,53,-1.13,-.18);
      c.lineWidth=6;
      c.strokeStyle=color;
      c.stroke();
      c.lineWidth=2;
      c.strokeStyle=paper;
      c.stroke();
      c.fillStyle=color;
      c.fill(new Path2D('M53 -10L56 -3L63 0L56 3L53 10L50 3L43 0L50 -3Z'));
      c.fillStyle=paper;
      c.fill(new Path2D('M53 -6L55 -2L59 0L55 2L53 6L51 2L47 0L51 -2Z'));
    }
  },true);
}

// The clear top of the dome keeps the moving castle and its banner readable.
// A repeated battlement pattern marks the protected perimeter, even at night.
function wardPaint() {
  const mat=paint(c=>{
    const light=c.createLinearGradient(0,0,0,128);
    light.addColorStop(0,'#84d8ff12');
    light.addColorStop(.65,'#89ceff29');
    light.addColorStop(1,'#4669f5ab');
    c.fillStyle=light;
    c.fillRect(0,0,128,128);
    c.strokeStyle='#c5fbffdd';
    c.lineWidth=3;
    c.stroke(new Path2D('M0 103H26V83H49V103H79V83H102V103H128M0 124H128'));
    c.fillStyle='#f4fdffce';
    c.fill(new Path2D('M64 44L67 59L75 64L67 69L64 84L61 69L53 64L61 59Z'));
  },true);
  mat.map.wrapS=THREE.RepeatWrapping;
  mat.map.repeat.x=6;
  return mat;
}

export function makePackArt(scene) {
  const root=group(scene);
  root.name='skill-packs';
  root.visible=false;
  const faces={}, trails={};
  for (const [kind,type] of Object.entries(packTypes)) {
    faces[kind]=face(kind);
    trails[kind]=trail(type.color);
  }
  const plane=new THREE.PlaneGeometry(1,1).rotateX(-PI/2);
  const coin=new THREE.CircleGeometry(.71,28);
  const bevel=new THREE.CylinderGeometry(.71,.66,.22,28).rotateX(PI/2);
  const brass=new THREE.MeshToonMaterial({color:0xffaf3e});
  const shell=new THREE.SphereGeometry(2.76,36,12,0,tau,0,PI/2).scale(1,1.56,1);
  const ward=wardPaint();
  const makePad=(holder,size)=>{
    const pad=new THREE.Mesh(plane,trails.speed);
    pad.scale.setScalar(size);
    holder.add(pad);
    return pad;
  };
  const parcels=Array.from({length:4},()=>{
    const holder=group(root), medal=group(holder);
    const rim=new THREE.Mesh(bevel,brass), badge=new THREE.Mesh(coin,faces.speed);
    badge.position.z=.115;
    medal.add(rim,badge);
    const wings=[-1,1].map(sign=>{
      const wing=part(medal,.54*sign,0,-.04,oval=>{
        for (let i=0;i<3;i++) {
          oval(0xe3aa51,.31-i*.045,.15-i*.155, .01,.39-i*.05,.13,.06,.42-i*.2,9);
          oval(0xfff6db,.31-i*.045,.18-i*.155, .05,.38-i*.05,.118,.06,.42-i*.2,9);
        }
      });
      wing.scale.x=sign;
      wing.castShadow=false;
      return wing;
    });
    const pad=makePad(holder,2.82);
    pad.position.y=.1;
    holder.visible=false;
    return {holder,medal,badge,wings,pad};
  });
  const buffs=Array.from({length:12},()=>makePad(root,4.68));
  const shields=Array.from({length:4},()=>{
    const dome=new THREE.Mesh(shell,ward);
    root.add(dome);
    return dome;
  });

  return g=>{
    root.visible=!!g?.packs;
    if (!root.visible) return;
    const t=g.elapsed;
    for (const {holder} of parcels) holder.visible=false;
    for (const pack of g.packs) {
      const {holder,medal,badge,wings,pad}=parcels[pack.id%4];
      holder.visible=true;
      holder.name='pack-'+pack.kind;
      holder.userData.id=pack.id;
      holder.position.set(pack.x,0,pack.z);
      const phase=t*3+pack.id;
      medal.position.y=1.02+.12*sin(phase);
      medal.rotation.set(-.67+.06*cos(phase),.14*sin(phase),.09*cos(phase));
      wings[0].rotation.z=-(wings[1].rotation.z=.3*sin(phase*2));
      badge.material=faces[pack.kind];
      pad.material=trails[pack.kind];
      pad.rotation.y=-t;
    }
    for (const u of g.units) {
      const pad=buffs[u.id];
      pad.visible=!!(u.hp && u.buff);
      if (!pad.visible) continue;
      pad.material=trails[u.buff.kind];
      const height=deckHeight(u.x,u.z) || ferryHeight(g.ferry,u.x,u.z);
      pad.position.set(u.x,height+.15+(u.lift || 0),u.z);
      pad.rotation.y=-t*2.7;
    }
    for (const [i,f] of g.forts.entries()) {
      const dome=shields[i];
      dome.visible=!!(f.ward && f.hp && !g.finale);
      if (!dome.visible) continue;
      dome.position.set(f.x,deckHeight(f.x,f.z),f.z);
      dome.rotation.y=t*.22;
      dome.scale.setScalar(1+.016*sin(t*4));
    }
  };
}
