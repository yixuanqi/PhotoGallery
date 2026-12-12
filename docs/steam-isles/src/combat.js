import { clamp, distance, dt, seat } from './drive.js';

const bearing=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x);
export function enemies(stage) {
  const foe=(kind,x,z,hp,r)=>({
    kind,x,z,hp,max:hp,r,yaw:Math.PI,age:0,stun:0,guard:0,hit:0,windup:0,stagger:0,
    limit:kind==='boss'?120:42
  });
  if (stage===1) return [foe('crab',-2,1.6,100,.61),foe('moth',.75,-2,80,.54)];
  if (stage===3) return [foe('boss',seat.x,seat.z,600,1.38)];
  return [];
}

export function nearest(g){
  return g.foes.reduce((best,f)=>!best || distance(g.p,f)<distance(g.p,best)?f:best,null);
}
export function cast(g,cmd) {
  const p=g.p, target=nearest(g);
  p.aim=cmd.aim??(target?bearing(p,target):p.yaw);
  if (p.shot || !cmd.fire) return;
  p.shot=48;
  const dx=Math.cos(p.aim), dz=Math.sin(p.aim);
  g.balls.push({x:p.x+dx*.4,z:p.z+dz*.4,dx,dz,life:61});
  g.emit('shoot',p);
}
function stagger(g,f,amount) {
  if(f.guard || f.stun || f.hp<=0) return;
  f.stagger+=amount;
  if(f.stagger>=f.limit) {
    f.stagger=0; f.stun=240; f.guard=600; f.windup=0;
    g.zones=g.zones.filter(w=>w.source!==f || w.linger>0);
    g.emit('stun',f);
  }
}

function zone(g,source,type,at,delay,r,yaw=0){
  g.zones.push({source,type,x:at.x,z:at.z,r,yaw,left:delay,total:delay,linger:0});
  source.windup=delay;
  g.emit('warn',source);
}
export function inZone(w,p) {
  if (distance(w,p)>w.r) return false;
  if (w.type==='mist') return true;
  const a=bearing(w,p)-w.yaw;
  if (w.type==='wave') return Math.cos(a)>=Math.cos(.65);
  const across=(p.z-w.z)*Math.cos(w.yaw)-(p.x-w.x)*Math.sin(w.yaw);
  return Math.cos(a)>=0 && Math.abs(across)<=.61;
}

function damage(g,n) {
  const p=g.p;
  if(p.invul || p.burst>12) return;
  p.hp=Math.max(0,p.hp-n); p.invul=65; g.emit('hit',p);
}

function act(g,f) {
  const p=g.p;
  f.age++;
  for (const key of ['windup','stun','guard','hit']) if(f[key]) f[key]--;
  if (f.stun || f.hp<=0) return;
  if(!f.windup) f.yaw=bearing(f,p);
  if(f.kind==='boss') {
    const cycle=(f.age-1)%1200;
    if(cycle===0 || (cycle===768&&!g.silenced)) zone(g,f,'wave',f,192,10,f.yaw);
    if(cycle===360 || (cycle===456&&f.hp<=300)) zone(g,f,'mist',p,168,1.4);
    if(cycle===600&&!g.silenced) g.emit('chime',g.plates[0]);
  } else {
    if (!f.windup) {
      const d=distance(f,p);
      const speed=(f.kind==='crab'?.95:.7)*dt;
      const length=clamp(d-(f.kind==='crab'?2:3),0,speed);
      f.x+=Math.cos(f.yaw)*length; f.z+=Math.sin(f.yaw)*length;
    }
    if(f.kind==='crab'&&f.age%490===100) zone(g,f,'line',f,132,4.7,f.yaw);
    if(f.kind==='moth'&&f.age%535===270) zone(g,f,'mist',p,168,1.25);
  }
}

export function combat(g,cmd,silence) {
  cast(g,cmd);
  for(const b of g.balls) {
    b.x+=b.dx*13*dt; b.z+=b.dz*13*dt; b.life--;
    const f=g.foes.find(e=>e.hp>0&&distance(e,b)<=e.r+.11);
    if (f) {
      b.life=0; f.hp=Math.max(0,f.hp-(f.stun?15:10)); f.hit=13;
      g.emit(f.hp?'spark':'break',b);
      stagger(g,f,6);
    }
  }
  g.balls=g.balls.filter(b=>b.life>0 && Math.abs(b.x)<15.2 && Math.abs(b.z)<10.2);
  g.foes=g.foes.filter(f=>f.hp>0);
  const echo=g.ghost;
  for (const f of g.foes) {
    if (silence) {
      g.zones=g.zones.filter(w=>w.type!=='wave');
      f.windup=0;stagger(g,f,45);
    }
    if(echo?.mode==='replay'&&!echo.touched.has(f)&&distance(echo,f)<=f.r+.6){
      echo.touched.add(f); stagger(g,f,24); g.emit('spark',f);
    }
    act(g,f);
  }
  g.zones=g.zones.filter(w=>{
    if (w.source.hp<=0) return false;
    if (w.linger) {
      if (inZone(w,g.p)) g.p.slow=3;
      return --w.linger>0;
    }
    if (--w.left>0) return true;
    if (w.type==='mist'&&echo?.mode==='stay'&&!echo.absorbed&&inZone(w,echo)) {
      echo.absorbed=true;g.emit('ready',echo);return false;
    }
    if (inZone(w,g.p)) damage(g,w.type==='wave'?16:w.type==='line'?12:10);
    g.emit('burst',w);
    if (w.type==='mist') {w.linger=360;return true;}
    if (w.type==='line') {
      w.source.x=clamp(w.x+Math.cos(w.yaw)*w.r,-14,14);
      w.source.z=clamp(w.z+Math.sin(w.yaw)*w.r,-9,9);
    }
    return false;
  });
}
