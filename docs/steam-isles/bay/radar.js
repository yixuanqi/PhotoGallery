import { factions } from './expedition.js?v=0.13.0';
import { river, beaconRadius, captureSeconds, beamWidth } from './tides.js?v=0.13.0';
import { ferry, lanes } from './ferry.js?v=0.13.0';
import { terrainAt } from './terrain.js?v=0.13.0';
import { packTypes } from './packs.js?v=0.13.0';

// Sample once per map, using exactly the road and mud contours the cars use.
const terrainLayers=new Map();
function routes(g) {
  if (terrainLayers.has(g.mapId)) return terrainLayers.get(g.mapId);
  const canvas=document.createElement('canvas');
  canvas.width=g.bounds.x*6;
  canvas.height=g.bounds.z*6;
  const ink=canvas.getContext('2d');
  for(let z=0;z<canvas.height;z++) for(let x=0;x<canvas.width;x++) {
    const ground=terrainAt(g.mapId,(x+.5)/3-g.bounds.x,(z+.5)/3-g.bounds.z);
    if (ground==='grass') continue;
    ink.fillStyle=ground==='trail'?'#ffdc826e':'#6e3924a0';
    ink.fillRect(x,z,1,1);
  }
  terrainLayers.set(g.mapId,canvas);
  return canvas;
}

// Share the silhouettes with the overhead labels. On a small radar keep
// just the gold disc and teal square rather than squeezing in tiny text.
export function dutyBadge(c,x,y,duty,size,letter=true) {
  const run=duty==='runner';
  c.save();
  c.translate(x,y);
  c.beginPath();
  c.roundRect(-size/2,-size/2,size,size,size*(run ? .5 : .21));
  c.lineWidth=size*.1;
  c.strokeStyle='#fff9df';
  c.fillStyle=run ? '#ffd149' : '#06695d';
  c.fill();
  c.stroke();
  if (letter) {
    c.scale(size/100,size/100);
    c.font='900 72px Microsoft YaHei,sans-serif';
    c.fillStyle=run ? '#673518' : '#fff9df';
    c.textAlign='center';
    c.textBaseline='middle';
    c.fillText(run ? '追' : '援',0,-3);
  }
  c.restore();
}

// Paint the diagonal channels in their local frame. A solid plank deck
// means a bridge is physically present. Dashed rails predict the next pair.
function pontoons(c,g) {
  const {start,half,center,width,span}=ferry;
  const {pair,warning,held}=g.ferry;
  const length=Math.hypot(g.bounds.x,g.bounds.z)-start;
  const pulse=.72+.27*Math.cos(g.elapsed*Math.PI*2);
  for (const {id,angle} of lanes) {
    const open=id%2===pair, leaving=held.includes(id);
    c.save();
    c.rotate(angle);
    c.fillStyle='#83dacb';
    c.fillRect(start,-half,length,2*half);
    c.fillStyle='#105779';
    c.fillRect(start,.4-half,length,2*half-.8);
    c.fillStyle='#70cecf';
    c.fillRect(center+8,-1.8,1.9,.44);
    c.fillRect(center+11,.55,2.7,.44);
    c.translate(center,0);
    if (open || leaving) {
      const amber=leaving || warning;
      c.fillStyle=amber ? '#f6932a' : '#27d9b3';
      c.fillRect(-width,-span,2*width,2*span);
      c.fillStyle=amber ? '#934620' : '#095f59';
      c.fillRect(.64-width,-span,2*width-1.28,2*span);
      c.fillStyle=amber ? '#ffcd59' : '#fff1b2';
      for (let i=-2;i<=2;i++) c.fillRect(1-width,(2*i-1)*span/5,2*width-2,2*span/5-.23);
      if (amber) {
        // Flash cream lights before the switch. After it, red entry
        // bars remain visible at both ends until the last car is clear.
        if (!leaving) c.globalAlpha*=pulse;
        c.fillStyle=leaving ? '#f13f20' : '#fff5cf';
        for (const sign of [-1,1]) c.fillRect(-width,sign*(span-.56)-.56,2*width,1.12);
      }
    } else {
      if (warning) {
        c.save();
        c.globalAlpha*=pulse;
        c.strokeStyle='#a0ffec';
        c.lineWidth=.76;
        c.setLineDash([1.45,.8]);
        c.strokeRect(-width,-span,2*width,2*span);
        c.restore();
      }
      c.rotate(-angle);
      c.beginPath();
      for (const sign of [-1,1]) {
        c.moveTo(-1.18,sign*1.18);
        c.lineTo(1.18,-sign*1.18);
      }
      c.lineCap='round';
      c.strokeStyle='#fff5db';
      c.lineWidth=1.52;
      c.stroke();
      c.strokeStyle='#df4531';
      c.lineWidth=.83;
      c.stroke();
    }
    c.restore();
  }
}

// The canvas is already in world units. Use the same water width, bridge
// footprints and scoring radius as the simulation, including mid-tide.
function channels(c,g) {
  const {radius,half,span,deck} = river;
  function arc(r,width,color,amount=1) {
    c.beginPath();
    c.arc(0,0,r,-Math.PI/2,2*Math.PI*amount-Math.PI/2);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  arc(radius,half*2,'#79d8ce');
  if (g.tide.deep>0) arc(radius,g.tide.deep*2,'#125d90');
  if (g.ferry) pontoons(c,g);
  c.save();
  for (let i=0;i<4;i++) {
    c.fillStyle = '#9a5c33';
    c.fillRect(radius-span,-deck,2*span,2*deck);
    c.fillStyle = '#ffd991';
    c.fillRect(radius-span,-deck+.63,2*span,2*deck-1.26);
    c.rotate(Math.PI/2);
  }
  c.restore();
  const b = g.beacon;
  if (b.chase && (b.preview || b.open)) {
    c.save();
    // The minimap's downward axis is +Z, so the sweep is clockwise here.
    c.beginPath();
    c.moveTo(0,0);
    c.arc(0,0,beaconRadius,b.angle-beamWidth/2,b.angle+beamWidth/2);
    c.closePath();
    c.fillStyle=b.open ? '#ffcd32e0' : '#ffdc6188';
    c.fill();
    if (!b.open) c.setLineDash([1,.65]);
    c.strokeStyle='#fff6bd';
    c.lineWidth=.42;
    c.stroke();
    c.restore();
  }
  if (!b.open) return;
  arc(beaconRadius,1.05,b.contested ? '#ffba39' : '#fff3b4');
  const owner=b.chase ? b.scorer : b.team;
  if (owner) {
    arc(beaconRadius,.75,factions[owner].color,Math.min(1,b.scores[owner]/captureSeconds));
  }
}

// Same orientation as the world. Squares are castles, crosses are camps,
// circles are living drivers. A gold outline marks the camera's subject.
export function radar(c,g,focus,cx,cz,halfX,halfZ,w,h) {
  const side = Math.round(Math.max(78,Math.min(w*.16,h*.225,212)));
  const x = w-side-Math.max(12,.015*w), y = Math.max(48,.082*h);
  const s = side/(2*g.bounds.x);
  c.save();
  c.translate(x+side/2,y+side/2);
  c.beginPath();
  c.roundRect(-side/2,-side/2,side,side,side*.105);
  c.fillStyle = '#1e594ddc';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#fff8d8';
  c.stroke();
  c.clip();
  c.scale(s,s);
  for (const {x,z,color} of Object.values(factions)) {
    c.beginPath();
    c.moveTo(0,0);
    c.lineTo((x-z)*g.bounds.x,(z+x)*g.bounds.z);
    c.lineTo((x+z)*g.bounds.x,(z-x)*g.bounds.z);
    c.fillStyle = color+'55';
    c.fill();
  }
  c.drawImage(routes(g),-g.bounds.x,-g.bounds.z,2*g.bounds.x,2*g.bounds.z);
  channels(c,g);
  c.fillStyle = '#fffcbe26';
  c.strokeStyle = '#fffcdada';
  c.lineWidth = 1.4/s;
  c.fillRect(cx-halfX,cz-halfZ,2*halfX,2*halfZ);
  c.strokeRect(cx-halfX,cz-halfZ,2*halfX,2*halfZ);
  for (const r of g.cover) {
    if (g.ferry && r.kind==='mill') {
      c.save();
      c.translate(r.x,r.z);
      c.rotate(-.46);
      c.fillStyle='#ffebbb';
      c.fillRect(-r.r,-.42,2*r.r,.84);
      c.fillRect(-.42,-r.r,.84,2*r.r);
      c.fillStyle='#ed8056';
      c.fillRect(-.5,-.5,1,1);
      c.restore();
      continue;
    }
    c.beginPath();
    c.arc(r.x,r.z,r.r,0,2*Math.PI);
    c.fillStyle = r.kind==='light' ? '#fff6bd' : '#203f37a6';
    c.fill();
    if (r.kind==='light' && g.beacon.chase && g.beacon.scorer) {
      c.beginPath();
      c.arc(r.x,r.z,r.r*.75,0,2*Math.PI);
      c.fillStyle=factions[g.beacon.scorer].color;
      c.fill();
    }
  }
  for (const item of g.packs) {
    const type=packTypes[item.kind];
    c.save();
    c.translate(item.x,item.z);
    c.rotate(Math.PI/4);
    c.fillStyle=type.color;
    c.strokeStyle='#fffde0';
    c.lineWidth=.58;
    c.fillRect(-1.55,-1.55,3.1,3.1);
    c.strokeRect(-1.55,-1.55,3.1,3.1);
    c.restore();
  }
  for (const b of g.bases) if (b.online) {
    c.fillStyle = '#fff9d8';
    c.fillRect(b.x-1.5,b.z-.45,3,.9);
    c.fillRect(b.x-.45,b.z-1.5,.9,3);
  }
  c.lineJoin = 'round';
  for (const f of g.forts) if (f.hp && !g.finale) {
    c.fillStyle = factions[f.team].color;
    c.fillRect(f.x-2,f.z-2,4,4);
    c.lineWidth = f===g.focus ? 1.2 : .65;
    c.strokeStyle = f.ward ? '#a6edff' : f===g.focus ? '#ffda46' : '#fff8de';
    c.strokeRect(f.x-2,f.z-2,4,4);
  }
  function mark(u,active) {
    if (!active && u.duty && u.team===g.team && !g.spectating && g.beacon.chase) {
      const large=side>=190;
      dutyBadge(c,u.x,u.z,u.duty,large ? 4.35 : 3.15,large);
      return;
    }
    c.fillStyle = factions[u.team].color;
    c.strokeStyle = active ? '#ffdf47' : '#fff8de';
    c.lineWidth = active ? 1 : .45;
    c.beginPath();
    if (active) {
      c.translate(u.x,u.z);
      c.rotate(u.yaw);
      c.moveTo(3.1,0);
      c.lineTo(-2,2.2);
      c.lineTo(-1.15,0);
      c.lineTo(-2,-2.2);
      c.closePath();
    } else c.arc(u.x,u.z,1.16,0,Math.PI*2);
    c.fill();
    c.stroke();
  }
  for (const u of g.units) if (u.hp && u!==focus) mark(u,false);
  if (focus.hp) mark(focus,true);
  c.restore();
  return {x,y,side};
}
