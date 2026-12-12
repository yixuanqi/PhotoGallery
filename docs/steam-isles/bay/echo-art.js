import { makeRider } from './crew.js?v=0.11.0';
import { factions } from './expedition.js?v=0.11.0';

// A replay keeps its pilot, joint animation and moving tracks. The moulds and
// painted textures can be shared with the real cars, the translucent ink cannot.
function makeSpirit(e) {
  const rider = makeRider(e.team,e.id%3);
  const inks = new Map();
  rider.root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const source = mesh.material;
    if (!inks.has(source)) {
      const ink = source.clone();
      ink.transparent = true;
      ink.color.setHex(0x55e6ff);
      ink.emissive.setHex(0x075987);
      inks.set(source,ink);
    }
    mesh.material = inks.get(source);
    mesh.castShadow = mesh.receiveShadow = false;
  });
  return { ...rider, inks };
}

export function makeEcho(scene,c,X,Y) {
  const spirits = new Map();
  let current;
  function update(e,player,clock,dt) {
    if (current) current.root.visible = false;
    current = null;
    if (!e) return;
    if (!spirits.has(e.id)) {
      const ghost = makeSpirit(e);
      scene.add(ghost.root);
      spirits.set(e.id,ghost);
    }
    current = spirits.get(e.id);
    current.root.visible = true;
    current.update(e,clock,dt);
    current.root.position.y = .19 + e.lift + .055*Math.sin(clock*6);
    // When replaying a stationary burst, keep the real car readable.
    const gap = player.hp ? Math.hypot(player.x-e.x,player.z-e.z) : 3;
    const opacity = Math.min(.77,.24+gap*.31) * Math.min(1,e.remaining/.26);
    for (const ink of current.inks.values()) ink.opacity = opacity;
  }

  function marks(e,clock,scale,tilt,brawl) {
    const x = X(e.x), y = Y(e.z);
    c.save();
    // A loose chain of bubbles fades out along the actual replay path.
    const path = e.trail;
    let px = x, py = y;
    for (let i=path.length-1; i>=0; i--) {
      const tx = X(path[i].x), ty = Y(path[i].z);
      if (Math.hypot(tx-px,ty-py)<scale*.38) continue;
      px = tx;
      py = ty;
      const t = (i+1)/path.length;
      c.globalAlpha = .25 + t*.66;
      c.fillStyle = '#39cbc9';
      c.strokeStyle = '#ebffff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(tx,ty-scale*.23*Math.sin(clock*6+t*8),scale*(.05+.095*t),0,2*Math.PI);
      c.fill();
      c.stroke();
    }
    c.globalAlpha = 1;
    c.lineWidth = Math.max(2,scale*.07);
    c.strokeStyle = '#daffff';
    c.setLineDash([scale*.42,scale*.22]);
    c.lineDashOffset = -clock*scale;
    c.beginPath();
    c.ellipse(x,y,scale*1.56,scale*1.56*tilt,0,0,Math.PI*2);
    c.stroke();
    c.setLineDash([]);
    // Use the space beneath the chassis so the countdown stays clear of HP.
    const size = Math.max(11,Math.min(15,scale*.36));
    const label = (brawl ? factions[e.team].name+' ' : '')+'回声 '+e.remaining.toFixed(1)+'s';
    c.font = 'bold '+size+'px Microsoft YaHei,sans-serif';
    const width = c.measureText(label).width + size;
    const by = y+scale*1.09+size*.52;
    c.beginPath();
    c.roundRect(x-width/2,by-size*.8,width,size*1.6,size*.8);
    c.fillStyle = brawl ? factions[e.team].color : '#105560';
    c.fill();
    c.strokeStyle = '#96fff3';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = '#e8fffa';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label,x,by);
    c.restore();
  }
  return { update, marks, get visible() { return !!current; } };
}
