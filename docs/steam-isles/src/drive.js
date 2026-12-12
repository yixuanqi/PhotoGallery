// One world unit is one hull length. Positive yaw turns toward +Z.
export const dt = 1 / 120;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
export const bollards = [[-9,-4],[-6,5],[-1.7,-5.7],[1.8,4.6],[9,5.95],[10.6,-5.4]]
  .map(([x,z]) => ({x,z,r:.58}));
export const seat = {x:8,z:0,r:1.23};
const HALF_X=.5, HALF_Z=.32;

function allowed(x,z,yaw,occupied) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  if (Math.abs(x)+Math.abs(c)*HALF_X+Math.abs(s)*HALF_Z>15 ||
      Math.abs(z)+Math.abs(s)*HALF_X+Math.abs(c)*HALF_Z>10) return false;
  function clear(o) {
    const dx=o.x-x, dz=o.z-z;
    if (Math.abs(dx)>2 || Math.abs(dz)>2) return true;
    const u=Math.max(0, Math.abs(dx*c+dz*s)-HALF_X);
    const v=Math.max(0, Math.abs(dz*c-dx*s)-HALF_Z);
    return u*u+v*v >= o.r*o.r;
  }
  return bollards.every(clear) && (!occupied || clear(seat));
}

export function drive(g, cmd) {
  const p=g.p, throttle=clamp(cmd.drive||0,-1,1);
  const yaw=p.yaw+clamp(cmd.turn||0,-1,1)*(150-60*Math.min(1,Math.abs(p.speed)/2.4))*Math.PI/180*dt;
  const boss=g.stage===3;
  if (allowed(p.x,p.z,yaw,boss)) p.yaw=yaw;
  const want=throttle*(throttle>=0?2.4:1.4);
  const accel=(want*p.speed<0?10:want===0?6:7.5)*dt;
  p.speed+=clamp(want-p.speed,-accel,accel);
  if (cmd.boost && p.pressure>=1 && !p.cool) {
    p.pressure--; p.cool=96; p.burst=30; p.sign=throttle<0?-1:1;
    g.emit('boost',p);
  }
  const d=(p.burst?4.8*p.sign:p.speed*(p.slow ? .75 : 1))*dt;
  const dx=d*Math.cos(p.yaw), dz=d*Math.sin(p.yaw);
  const x=p.x, z=p.z;
  // Even a full boost travels at most 0.04 units per tick.
  if (allowed(x+dx,z+dz,p.yaw,boss)) {p.x+=dx;p.z+=dz;}
  else if (allowed(x+dx,z,p.yaw,boss)) p.x+=dx;
  else if (allowed(x,z+dz,p.yaw,boss)) p.z+=dz;
  const actual=Math.hypot(p.x-x,p.z-z);
  p.rolling=Math.sign(d)*actual/dt;
  if (!p.burst && actual>.00001) {
    p.rest=0;
    if (p.pressure<3) {
      p.travel+=actual;
      if (p.travel>=2.5) {p.travel-=2.5;p.pressure++;}
    }
  } else if (++p.rest>=480) {
    p.rest=0;
    if (p.pressure<2) p.pressure++;
  }
}
