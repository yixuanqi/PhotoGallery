// Windmill Ferry uses the same four diagonal coordinate frames as driving.
// In each frame X runs out to sea and Z runs from one bank to the other.
import { lanes, ferry } from '../bay/ferry.js?v=0.13.0';
import { add, batch, group, mat as M } from './kit.js';
import { createPaintedBrushTexture, makeStorybookMat, seed } from './paint.js';

const {start,half,center,width,span} = ferry;
const {sin,cos,PI} = Math;
const go=0x18b39b, wait=0xf59527, stop=0xd74e39;
let grain;
export function wheat() {
  return grain ??= createPaintedBrushTexture('#9fc268','#d69a51','#fce28b');
}

// The deep strip covers the shallow ring at the junction. Its two pointed
// corners follow the square coast so the water reaches the surrounding sea.
function canal(parent,water,corner) {
  const shape=new THREE.Shape();
  shape.moveTo(start,-half);
  shape.lineTo(corner-half,-half);
  shape.lineTo(corner,0);
  shape.lineTo(corner-half,half);
  shape.lineTo(start,half);
  shape.closePath();
  const stream=new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-PI/2),water);
  stream.name='ferry-channel';
  stream.position.y=.117;
  stream.receiveShadow=true;
  parent.add(stream);
  // Hide the straight seam where the mint shallows meet the permanent
  // channel. The foam stays close to the true lip even at full tide.
  const positions=[],triangles=[];
  for (let i=0;i<=64;i++) {
    const z=half*(i/32-1), lip=start+.068*sin(7*z)+.033*sin(18*z);
    const breadth=.093+.027*cos(4*z);
    positions.push(lip-breadth,.131,z,lip+breadth,.131,z);
    const v=i*2;
    if (i) triangles.push(v-2,v,v+1,v-2,v+1,v-1);
  }
  const foam=new THREE.BufferGeometry();
  foam.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  foam.setIndex(triangles);
  parent.add(new THREE.Mesh(foam,M.foam));
}

// Bank decorations are low, painted brush marks. Only the mills themselves
// have a solid footprint. Batch all the small blossoms across the whole map.
function hedgerows(play,corner,rnd) {
  const art=group(play);
  const dab=new THREE.CircleGeometry(1,7).rotateX(-PI/2);
  for (const {angle} of lanes) {
    const dot=(ink,u,v,y,w,d,yaw=0)=>add(art,dab,ink,u*cos(angle)-v*sin(angle),y,
      u*sin(angle)+v*cos(angle),w,1,d,0,0,yaw-angle);
    for (const sign of [-1,1]) {
      const shore=sign*half;
      for (let i=0;i<17;i++) {
        const v=sign*rnd()*(half-.15);
        dot(i%3?M.foam:M.pond,start+.14+rnd()*.4,v,.134,.035+rnd()*.078,.028+rnd()*.137);
      }
      for(let u=13.35;u<corner-half-.5;u+=.38) {
        dot(M.sand,u,shore,.036,.5,.23+rnd()*.18);
        if (Math.abs(u-center)<width+.8) continue;
        dot(rnd()<.5?M.pad:M.lime,u,shore+sign*.55,.041,.28,.14,rnd()*3);
        if (rnd()>.54 || u>corner-half-1.5) continue;
        const v=shore+sign*(.55+rnd()*.65);
        const color=rnd()<.3 ? M.blush : M.bright;
        for (let j=0;j<5;j++) {
          const a=j*2*PI/5;
          dot(color,u+.122*sin(a),v+.122*cos(a),.045,.091,.112,a);
        }
        dot(M.duckYellow,u,v,.05,.086,.086);
      }
      // Short lines of foam break along both banks and drift downstream.
      for (let i=0;i<42;i++) {
        const u=start+.5+rnd()*(corner-half-start-1);
        const v=shore-sign*(i%3?.06+rnd()*.11:rnd()*2.85);
        dot(i%4?M.foam:M.pond,u,v,.124,.09+rnd()*.39,.024+rnd()*.04);
      }
    }
  }
  batch(art).traverse(o=>{o.castShadow=false;});
}

function drawDeck() {
  // Small pairs of painted nails, sun-bleached planks and woven trim.
  const tile=document.createElement('canvas');
  tile.width=384;
  tile.height=576;
  const c=tile.getContext('2d'), rnd=seed(412);
  c.fillStyle='#874934';
  c.fillRect(0,0,384,576);
  for(let i=0;i<16;i++) {
    const y=i*36;
    c.fillStyle=['#f4ba66','#edac5e','#f7c474','#e8a461'][i%4];
    c.fillRect(0,y,384,34);
    c.fillStyle='#ffe09c';
    c.fillRect(0,y,384,2);
    for (let n=0;n<9;n++) {
      c.fillStyle=n%2 ? '#ed86475e' : '#ffe49b97';
      c.fillRect(384*rnd(),y+4+27*rnd(),14+35*rnd(),2);
    }
    for (const x of [32,352]) {
      c.beginPath();
      c.arc(x,y+17,3.4,0,PI*2);
      c.fillStyle='#915028';
      c.fill();
    }
  }
  for (const x of [0,365]) {
    c.fillStyle='#6c442b';
    c.fillRect(x,0,19,576);
    for (let i=0;i<24;i++) {
      c.fillStyle=i%4?'#159785':'#fffcdf';
      c.fillRect(x+2,i*24,15,24);
    }
  }
  return makeStorybookMat(new THREE.CanvasTexture(tile));
}

function crossing(parent,timbers,signal) {
  const deck=group(parent,center,0);
  add(deck,'box',M.brown,0,.121,0,2*width,.069,2*span);
  add(deck,new THREE.PlaneGeometry(2*width,2*span).rotateX(-PI/2),timbers,0,.16,0,1,1,1);
  const markers=group(parent,center), buoys=group(parent,center);
  const arrows=group(parent,center), crosses=group(parent,center);
  const stacks=[];
  for (const side of [-1,1]) {
    // Fold a short stack of planks onto each landing when the span is up.
    // Nothing stretches out over the water once the route has closed.
    const ramp=group(parent,center,.07,side*half);
    for (let j=0;j<3;j++) {
      const h=.111*j;
      add(ramp,'box',M.brown,0,h,side*.52,width*2,.102,1.01);
      add(ramp,'box',M.boards,0,h+.028,side*.52,width*2-.036,.091,.96);
    }
    for (const end of [-1,1]) {
      add(ramp,'box',M.hullCream,end*(width-.45),.239,side*.52,.65,.133,1.01);
      add(ramp,'box',signal,end*(width-.45),.254,side*.52,.33,.135,1.03);
    }
    batch(ramp);
    stacks.push(ramp);
    for (const end of [-1,1]) {
      const x=side*(width+.37), z=end*(half-.62);
      add(buoys,'post',M.brown,x,.17,z,.318,.14,.318);
      add(buoys,'post',M.bright,x,.31,z,.29,.19,.29);
      add(buoys,'oval',signal,x,.47,z,.27,.32,.27);
      add(buoys,'bud',M.bright,x-.06,.68,z+.1,.1,.08,.1);
      // Short, striped mooring cleats on the very edge of the landing.
      const u=side*(width-.13), v=end*(span-.26);
      add(markers,'post',M.brown,u,.188,v,.17,.37,.17);
      add(markers,'post',M.bright,u,.29,v,.175,.11,.175);
      add(markers,'post',signal,u,.424,v,.18,.16,.18);
    }
    // Visible from either approach. EXIT keeps arrows facing the shore.
    for (const hand of [-1,1]) {
      // A world diagonal already projects as a cross from the game camera.
      const turn=hand>0?PI/2:0;
      add(crosses,'box',M.bright,0,.44,side*(half+.54),1.39,.044,.38,0,0,turn);
      add(crosses,'box',signal,0,.48,side*(half+.54),1.22,.05,.20,0,0,turn);
      for (const v of [1.5,2.2]) {
        add(arrows,'box',signal,hand*.39,.18,side*v,1.21,.034,.36,0,0,hand*side*.59);
        add(arrows,'box',M.bright,hand*.39,.21,side*v,1.08,.04,.205,0,0,hand*side*.59);
      }
    }
  }
  for (const part of [markers,buoys,arrows,crosses]) batch(part);
  return {deck,buoys,arrows,crosses,stacks};
}

function windmill(play,{x,z,r},signal) {
  const hill=group(play,x,0,z), base=group(hill), head=group(hill);
  hill.scale.setScalar(r/1.5);
  add(base,'post',M.stairMoss,0,.18,0,1.5,.36,1.5);
  add(base,'post',M.stairStone,0,.37,0,1.39,.16,1.39);
  add(base,new THREE.CylinderGeometry(.76,1.12,2.08,16),M.hullCream,0,1.46,0,1,1,1);
  add(base,'post',M.brown,0,2.43,0,.98,.15,.98);
  add(head,'cone',M.accentCoral,0,2.97,0,1.02,1.02,1.02);
  add(head,'oval',M.ochre,0,3.51,0,.16,.17,.16);
  add(head,'post',M.brown,0,2.48,1.01,.11,.52,.11,0,PI/2);
  add(base,'box',M.woodWarm,0,.87,1.02,.52,.92,.1);
  add(base,'post',M.brown,0,1.32,1.03,.26,.107,.26,0,PI/2);
  for (const s of [-1,1]) {
    add(base,'oval',M.treeFoliage1,.78*s,.6,.92,.42,.39,.4);
    add(base,'bud',M.bright,.92*s,.93,.96,.122,.12,.11);
    add(base,'bud',M.duckYellow,.64*s,.94,.98,.14,.13,.12);
  }
  batch(base);
  const sails=group(head,0,2.48,1.22);
  // Rotation of the head is independent of the four canvas sails.
  for (let i=0;i<4;i++) {
    const a=i*PI/2;
    const bar=(ink,d,w,h,z)=>add(sails,'box',ink,d*cos(a),d*sin(a),z,w,h,.07,a);
    bar(M.brown,.91,1.82,.11,0);
    bar(M.hullCream,1.1,1.26,.38,.069);
    bar(signal,1.54,.21,.39,.12);
    for (let k=0;k<3;k++) bar(M.ochre,.55+k*.33,.036,.38,.116);
  }
  add(sails,'post',M.brown,0,0,.12,.29,.22,.29,0,PI/2);
  add(sails,'oval',signal,0,0,.23,.206,.206,.14);
  batch(sails);
  return {head,sails};
}

export function makeFerryArt(play,cover,edge) {
  const water=makeStorybookMat(createPaintedBrushTexture('#237fa8','#1d5486','#5ac6d2'));
  water.map.repeat.set(.135,.135);
  const corner=edge*Math.SQRT2;
  const timbers=drawDeck();
  hedgerows(play,corner,seed(129));
  const bridges=lanes.map(({id,angle,sx,sz})=>{
    const parent=group(play);
    parent.name='ferry-lane-'+id;
    parent.rotation.y=-angle;
    canal(parent,water,corner);
    const signal=new THREE.MeshBasicMaterial({color:go});
    const parts=crossing(parent,timbers,signal);
    parts.deck.name='ferry-deck-'+id;
    const site=cover.find(p=>p.kind==='mill' && p.x*sx>0 && p.z*sz>0);
    const mill=site && windmill(play,site,signal);
    return {id,signal,mill,...parts};
  });
  return g=>{
    const {pair,held,warning}=g.ferry, t=g.elapsed;
    const blink=sin(PI*4*t)>0;
    const openLight=warning ? (blink ? 0xffdd59 : wait) : go;
    const closedLight=warning && blink ? 0x92ffe3 : stop;
    // The rotors face along the active diagonal. Turn all four heads
    // together during the warning and keep the masonry firmly planted.
    const sway=THREE.MathUtils.smoothstep(t%ferry.period,ferry.period-ferry.warning,ferry.period);
    const heading=(pair?1:-1)*(1-2*sway)*PI/4;
    water.map.offset.set(-.071*t,.021*sin(t));
    for (const {id,deck,buoys,arrows,crosses,mill,signal,stacks} of bridges) {
      const open=id%2===pair, exiting=held.includes(id);
      if (deck.visible && !open && !exiting) deck.userData.fold=t;
      deck.visible=open || exiting;
      for (const pile of stacks) {
        pile.visible=!deck.visible;
        const progress=Math.min(t-(deck.userData.fold??0),ferry.period-t%ferry.period);
        pile.scale.y=.33+.67*THREE.MathUtils.smoothstep(progress,0,.48);
      }
      arrows.visible=deck.visible;
      crosses.visible=!open;
      signal.color.setHex(exiting ? wait : open ? openLight : closedLight);
      buoys.position.y=.057*sin(t*3+id);
      if (mill) {
        mill.head.rotation.y=heading;
        mill.sails.rotation.z=-.8*t+.37*id;
      }
    }
  };
}
