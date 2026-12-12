import { factions } from './expedition.js?v=0.7.0';
import { river, beaconRadius, captureSeconds } from './tides.js?v=0.7.0';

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
  if (!b.open) return;
  arc(beaconRadius,1.05,b.contested ? '#ffba39' : '#fff3b4');
  if (b.team && !b.contested) {
    arc(beaconRadius,.75,factions[b.team].color,Math.min(1,b.scores[b.team]/captureSeconds));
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
    c.lineTo((x-z)*29,(z+x)*29);
    c.lineTo((x+z)*29,(z-x)*29);
    c.fillStyle = color+'55';
    c.fill();
  }
  channels(c,g);
  c.fillStyle = '#fffcbe26';
  c.strokeStyle = '#fffcdada';
  c.lineWidth = 1.4/s;
  c.fillRect(cx-halfX,cz-halfZ,2*halfX,2*halfZ);
  c.strokeRect(cx-halfX,cz-halfZ,2*halfX,2*halfZ);
  for (const r of g.cover) {
    c.beginPath();
    c.arc(r.x,r.z,r.r,0,2*Math.PI);
    c.fillStyle = r.kind ? '#fff6bd' : '#203f37a6';
    c.fill();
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
    c.strokeStyle = f===g.focus ? '#ffda46' : '#fff8de';
    c.strokeRect(f.x-2,f.z-2,4,4);
  }
  function mark(u,active) {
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
