import { factions } from './expedition.js?v=0.11.0';

const paper='#fff9dc', gold='#ffc640', ink='#864121', shine='#fff2a4';
const accent=team=>Object.hasOwn(factions,team) ? factions[team].color : factions.duck.color;
// The same three patterns are stitched onto the cloth and enamelled on the medal.
// Everything fits a 64-unit square, including the tiny points on the crown.
const patterns={
  finish:[
    [gold,'M29 6h4v34h-4zM33 6l14 4-14 5z'],
    [paper,'M26 10Q14 19 7 36l19-2zM36 17l17 19-17-2z'],
    [gold,'M5 39q27 3 54 0L48 51H16Z',ink],
    [shine,'M8 39h48l-3 4H11z'],
    ['#69e7dc','M4 51q7 6 14 0 7 6 14 0 7 6 14 0 7 6 14 0v4q-7 7-14 1-7 6-14 0-7 6-14 0-7 6-14 0z'],
  ],
  podium:[
    [paper,'M24 28h16l5 28H19z',ink],
    [gold,'M15 29l17-16 17 16zM15 54h34v5H15z',ink],
    [ink,'M28 54v-7a4 4 0 0 1 8 0v7z'],
    [shine,'M32 24L12 13l7-9 13 17 17-17 8 10-21 10 21 13-9 8-16-19-16 19-9-8z',ink],
    [gold,'M39 24a7 7 0 1 1-14 0 7 7 0 1 1 14 0',ink],
    [paper,'M34 22a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  ],
  champion:[
    [gold,'M6 19l14 11 12-19 12 19 14-11-6 29H12zM12 49h40v6H12z',ink],
    [shine,'M8 22l12 10 12-17 12 17 12-10-2 9-11 7-11-9-11 9-11-7z'],
    [paper,'M32 22l3 10 8 4-8 3-3 9-3-9-8-3 8-4zM9 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0M63 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0M32 1l3 6 5 2-5 2-3 6-3-6-5-2 5-2z'],
    [shine,'M15 50h34v2H15z'],
  ],
};

export function flagArt(type,team) {
  if (!Object.hasOwn(patterns,type)) return '';
  const tint=accent(team);
  const motif=patterns[type].map(([color,d,line])=>
    '<path fill="'+color+'" stroke="'+(line || 'none')+'" d="'+d+'"/>').join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false" stroke-linejoin="round">
    <path fill="${tint}" stroke="${ink}" stroke-width="2.5" d="M29 57 14 94l15-5 8 8 13-29 13 29 8-8 15 5-15-37Z"/>
    <path stroke="${gold}" stroke-width="3.5" d="M33 65 22 89m45-24 11 24"/>
    <circle cx="50" cy="45" r="40" fill="#d88729" stroke="${ink}" stroke-width="3"/>
    <circle cx="50" cy="42" r="39" fill="${gold}" stroke="${ink}" stroke-width="2.4"/>
    <circle cx="50" cy="42" r="33" fill="${tint}" stroke="${paper}" stroke-width="3"/>
    <path d="M21 22Q29 9 46 7M78 65q4-5 6-11" fill="none" stroke="${shine}" stroke-width="4" stroke-linecap="round"/>
    <g transform="translate(21.2 14) scale(.9)" stroke-width="2.25">${motif}</g>
  </svg>`;
}

const fabrics=new Map();
function fabric(type,team) {
  const tint=accent(team), key=tint+type;
  if (fabrics.has(key)) return fabrics.get(key);
  const tile=document.createElement('canvas');
  tile.width=256;
  tile.height=160;
  const c=tile.getContext('2d');
  c.lineJoin='round';
  const hem=new Path2D('M3 4H252L216 80 252 156H3Z');
  c.fillStyle=tint;
  c.fill(hem);
  c.clip(hem);
  c.strokeStyle=gold;
  c.lineWidth=25;
  c.stroke(hem);
  c.strokeStyle=ink;
  c.lineWidth=6;
  c.stroke(hem);
  c.fillStyle=paper;
  c.fillRect(15,0,5,160);
  c.translate(48,16);
  c.scale(2,2);
  c.lineWidth=2.25;
  for (const [color,d,line] of patterns[type]) {
    const path=new Path2D(d);
    c.fillStyle=color;
    c.fill(path);
    if (line) {
      c.strokeStyle=line;
      c.stroke(path);
    }
  }
  const map=new THREE.CanvasTexture(tile);
  const cloth=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,alphaTest:.45,vertexColors:true});
  fabrics.set(key,cloth);
  return cloth;
}

function hoist(rider,team,material) {
  const pennant=new THREE.Group();
  pennant.name='cup-flag';
  // Attach to the outside corner of the rear deck so the pilot can look
  // around without swinging the sail in front of their face.
  const side=team==='duck' || team==='bear' ? 1 : -1;
  pennant.position.set(-1.64,1.42,side*1.1);
  rider.root.add(pennant);
  const spar=new THREE.Mesh(new THREE.CylinderGeometry(.032,.045,2,8),
    new THREE.MeshStandardMaterial({color:ink}));
  spar.position.y=1;
  pennant.add(spar);
  const finial=new THREE.Mesh(new THREE.SphereGeometry(.1,10,7),new THREE.MeshBasicMaterial({color:gold}));
  finial.position.y=2;
  pennant.add(finial);
  const shape=new THREE.PlaneGeometry(1.54,.96,12,1);
  shape.translate(-.77,1.42,0);
  const {position,uv}=shape.attributes;
  const color=new THREE.BufferAttribute(new Float32Array(position.count*3),3);
  shape.setAttribute('color',color);
  for(let i=0;i<uv.count;i++) uv.setX(i,1-uv.getX(i));
  const cloth=new THREE.Mesh(shape,material);
  cloth.name='cup-cloth';
  pennant.add(cloth);
  function flutter(clock) {
    for (let i=0;i<position.count;i++) {
      const t=uv.getX(i), phase=t*6.9-clock*5;
      const light=.92+.08*Math.cos(phase);
      position.setZ(i,t*(side*.76+.125*Math.sin(phase)));
      position.setY(i,.94+.96*uv.getY(i)+t*(.07*Math.sin(phase-.9)-.08));
      color.setXYZ(i,light,light,light);
    }
    position.needsUpdate=color.needsUpdate=true;
  }
  return {pennant,cloth,flutter};
}

export function makeCupFlag(rider) {
  const standard=rider.root.getObjectByName('team-flag');
  let flag;
  return (type,team,clock)=>{
    const enabled=Object.hasOwn(patterns,type);
    standard.visible=!enabled;
    if (!enabled) {
      if (flag) flag.pennant.visible=false;
      return;
    }
    if (!flag) flag=hoist(rider,team,fabric(type,team));
    const {pennant,cloth}=flag;
    if (pennant.userData.type!==type || pennant.userData.team!==team) {
      cloth.material=fabric(type,team);
      pennant.userData.type=type;
      pennant.userData.team=team;
    }
    pennant.visible=true;
    flag.flutter(clock);
  };
}
