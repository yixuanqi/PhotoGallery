// Draw the same little shapes on the active skill and on departing drivers.
// Local lengths are in world units, except for the size of a single fleck.
const tau = Math.PI*2;
const inks = {duck:'#70ddff',bear:'#ffb11c',rabbit:'#ff9abd',squirrel:'#acff67'};

export function fleck(c,team,x,y,size,angle) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(size,size);
  c.lineJoin = 'round';
  c.fillStyle = inks[team];
  c.strokeStyle = '#fffcec';
  c.lineWidth = .24;
  c.beginPath();
  if (team==='duck') {
    c.arc(0,0,1,0,tau);
  } else if (team==='bear') {
    for (let i=0;i<6;i++) c.lineTo(Math.cos(i*tau/6),Math.sin(i*tau/6));
  } else if (team==='rabbit') {
    c.moveTo(0,1.28);
    c.bezierCurveTo(-1.51,.28,-.66,-1.75,0,-.79);
    c.bezierCurveTo(.66,-1.75,1.51,.28,0,1.28);
  } else {
    c.moveTo(0,1.26);
    c.quadraticCurveTo(-1.64,.13,0,-1.34);
    c.quadraticCurveTo(1.43,-.2,0,1.26);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.beginPath();
  if (team==='squirrel') {
    c.strokeStyle = '#238c64';
    c.moveTo(0,1.26);
    c.quadraticCurveTo(-.19,.69,0,-.39);
  } else c.arc(0,0,.58,3.6,4.65);
  c.stroke();
  c.restore();
}

export function skill(c,u,x,y,scale,tilt,t) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  c.lineCap = 'round';
  if (u.drift) {
    c.scale(1,tilt);
    c.rotate(u.slideYaw+(u.burst<0 ? Math.PI : 0));
    c.globalAlpha = Math.min(1,u.drift*9);
    for (const s of [-1,1]) {
      c.beginPath();
      c.moveTo(-.97,s*.96);
      c.quadraticCurveTo(-2.23,s*1.96,-3.91,s*1.81);
      c.quadraticCurveTo(-2.29,s*1.61,-.97,s*.96);
      c.fillStyle = '#56ceee';
      c.strokeStyle = '#eeffff';
      c.lineWidth = .055;
      c.fill();
      c.stroke();
      for (let i=0;i<5;i++) {
        const a = (t*2.7+i*.2+s*.04+1)%1;
        fleck(c,'duck',-1.31-a*3.08,s*(1.23+a*.93+.27*Math.sin(a*9+i)),.17-.1*a,i);
      }
    }
  } else if (u.guard) {
    c.globalAlpha = Math.min(1,u.guard*6);
    c.translate(0,-.36);
    c.scale(1,.74);
    const r = 2+.035*Math.sin(t*11);
    const glaze = c.createRadialGradient(0,0,1,0,0,r);
    glaze.addColorStop(0,'#ffca230a');
    glaze.addColorStop(1,'#ffb300a9');
    c.beginPath();
    c.arc(0,0,r,0,tau);
    c.fillStyle = glaze;
    c.fill();
    c.lineWidth = .13;
    c.strokeStyle = '#fd9a11';
    c.stroke();
    c.lineWidth = .06;
    c.strokeStyle = '#fff8af';
    c.stroke();
    c.beginPath();
    c.arc(0,0,r-.17,3.48,3.94);
    c.stroke();
    for (let i=0;i<6;i++) {
      const a = i*tau/6+.18*Math.sin(t*5);
      fleck(c,'bear',r*Math.cos(a),r*Math.sin(a),.214,a);
    }
  } else if (u.lift) {
    // Leave the landing marker on the ground under the airborne carriage.
    c.globalAlpha = Math.min(1,u.lift*2);
    for (const s of [-1,1]) {
      c.beginPath();
      c.ellipse(0,0,1.48,.98,0,s>0 ? .18 : 2.1,s>0 ? 1.04 : 2.96);
      c.lineWidth = .096;
      c.strokeStyle = '#ffebf1';
      c.stroke();
      for (let i=0;i<3;i++) {
        const a = (t*2+i*.33)%1;
        fleck(c,'rabbit',s*(1.18+.75*a),.28+a-.6*u.lift,.21-.1*a,s*(a*3-.5));
      }
    }
  }
  c.restore();
}

export function leaves(c,e,X,Y,scale,t) {
  c.save();
  c.globalAlpha = Math.min(1,e.remaining/.26);
  let x=X(e.x), y=Y(e.z);
  for (const s of [-1,1]) {
    const h = y-scale*(.17+.12*Math.sin(t*5+s));
    fleck(c,'squirrel',x+s*scale*1.6,h,scale*.27,s*.45);
    fleck(c,'squirrel',x+s*scale*1.85,h+scale*.17,scale*.18,s*1.28);
  }
  for (let i=e.trail.length-1;i>=0;i--) {
    const tx = X(e.trail[i].x), ty = Y(e.trail[i].z);
    if (Math.hypot(tx-x,ty-y)<scale*.81) continue;
    x=tx;
    y=ty;
    fleck(c,'squirrel',x,y-scale*.32,scale*(.09+.12*i/e.trail.length),i+t*3);
  }
  c.restore();
}
