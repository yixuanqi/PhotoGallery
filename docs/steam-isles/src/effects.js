import { plateDown, historyAt } from './sim.js';
import { distance, clamp } from './drive.js';
import { nearest } from './combat.js';

const gold='#ffd177',mint='#62ffe4',ink='#102a32',coral='#ff6443',tau=Math.PI*2;
export function makeEffects(canvas){
  const ctx=canvas.getContext('2d');
  let W,H,fx=[],now=0;
  function resize(w,h) {
    W=w;H=h;
    const d=Math.min(1.7,devicePixelRatio);
    canvas.width=w*d;canvas.height=h*d;
    ctx.setTransform(d,0,0,d,0,0);
  }
  function emit(type,p) {
    const colors={boost:gold,ready:gold,echo:mint,hit:coral,break:gold,stun:mint,spark:mint,burst:coral};
    if(colors[type])fx.push({type,color:colors[type],x:p.x,z:p.z,start:now,duration:type==='spark'?.23:.54});
  }
  function ring(x,y,r,c,w=2,portion=1){
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();
    ctx.ellipse(x,y,r,r*.8,0,-Math.PI/2,portion*tau-Math.PI/2);ctx.stroke();
  }
  function disk(x,y,r,c){
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
  }
  function tag(x,y,text,color=gold) {
    const size=H<520?12:14;
    ctx.font='bold '+size+'px "Microsoft YaHei", sans-serif';
    const w=ctx.measureText(text).width+18;
    ctx.fillStyle='#0e282ef0';ctx.beginPath();
    ctx.roundRect(x-w/2,y-12,w,24,6);ctx.fill();
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,x,y);
  }
  function markZone(w,project,s) {
    const [x,y]=project(w.x,w.z);
    const mist=w.type==='mist',c=mist?'#b982ef':coral;
    const amount=1-w.left/w.total;
    ctx.save();
    ctx.translate(x,y);ctx.scale(s,.8*s);ctx.rotate(w.yaw);
    ctx.beginPath();
    if(mist)ctx.arc(0,0,w.r,0,tau);
    else if(w.type==='line')ctx.rect(0,-.61,w.r,1.22);
    else{ctx.moveTo(0,0);ctx.arc(0,0,w.r,-.65,.65);ctx.closePath();}
    ctx.fillStyle=w.linger?'#8655d13b':mist?'#9f5bc33f':'#e6442c47';ctx.fill();
    ctx.strokeStyle=w.linger?'#c7b4da77':c;
    ctx.lineWidth=2.2/s;ctx.stroke();
    ctx.clip();
    if(!w.linger){
      ctx.lineWidth=.034;ctx.strokeStyle='#ffdfb45e';
      ctx.beginPath();
      for(let i=-16;i<16;i+=.46){ctx.moveTo(i-7,-7);ctx.lineTo(i+7,7);}
      ctx.stroke();
      ctx.fillStyle=c+'60';if(mist){ctx.beginPath();ctx.arc(0,0,w.r,0,tau);ctx.arc(0,0,w.r*(1-amount),0,tau,true);ctx.fill();}
      else ctx.fillRect(0,-w.r,w.r*amount,w.r*2);
      ctx.lineWidth=.045;ctx.strokeStyle='#fff2bb';ctx.beginPath();
      if(mist)ctx.arc(0,0,w.r*(1-amount),0,tau);
      else{ctx.moveTo(amount*w.r,-7);ctx.lineTo(amount*w.r,7);}
      ctx.stroke();
    }
    ctx.restore();
  }
  function marker(target,label,project) {
    const [x,y]=project(target.x,target.z);
    const yEdge=W<650?155:H<520?84:120;
    const a=clamp(x,50,W-50), b=clamp(y,yEdge,H-(W<650?218:95));
    if(Math.abs(a-x)+Math.abs(b-y)<2)return;
    const angle=Math.atan2(y-b,x-a);
    tag(a,b,label);
    ctx.save();ctx.translate(a,b);ctx.rotate(angle);
    ctx.fillStyle=gold;
    ctx.beginPath();ctx.moveTo(39,0);ctx.lineTo(30,-6);ctx.lineTo(30,6);ctx.fill();ctx.restore();
  }
  function render(g,project,s,t,cover){
    now=t;ctx.clearRect(0,0,W,H);
    if(cover)return;
    const p=g.p;
    const [px,py]=project(p.x,p.z);
    for(const w of g.zones)markZone(w,project,s);

    if(g.mode==='replay'&&g.history.length){
      ctx.beginPath();
      for(let i=0;i<g.history.length;i+=4){
        const m=historyAt(g,i);ctx.lineTo(...project(m.x,m.z));
      }
      ctx.setLineDash([6,5]);ctx.strokeStyle=mint;ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
      const a=historyAt(g);
      ring(...project(a.x,a.z),s*.23,mint);
    }

    for(const b of g.plates){
      if(!g.lit)continue;
      const [x,y]=project(b.x,b.z),down=plateDown(g,b),r=.65*s;
      const tint=g.lit?(down?mint:gold):'#b1c4b9';
      if(!down){
        ctx.beginPath();ctx.ellipse(x,y,r,r*.8,0,0,tau);ctx.fillStyle='#12343c95';ctx.fill();
        ctx.fillStyle=tint;ctx.font='bold '+Math.floor(r*(b.name.length>1?.49:.75))+'px Georgia,serif';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(b.name,x,y);
      }
      ring(x,y,r,ink,7);ring(x,y,r,tint,3);
      ctx.setLineDash([2,6]);ring(x,y,r+7,tint,2);ctx.setLineDash([]);
      if(g.held)ring(x,y,r+8,'#fff5bd',6,g.held/g.need);
      if(g.lit){
        const msg=down?b.name+' · 已压住':g.stage===3?'压板消音':b.name+' 板';
        tag(x,y-r*.8-28+Math.sin(t*3)*2,msg,tint);
      }
    }

    if(g.ghost){
      const [x,y]=project(g.ghost.x,g.ghost.z);
      ring(x,y,s*.58,ink,5);
      ring(x,y,s*.58,mint,3,1-g.ghost.age/g.ghost.life);
      if(distance(p,g.ghost)>.9)tag(x,y+s*.65+10,((g.ghost.life-g.ghost.age)/120).toFixed(1)+' s',mint);
    }
    // Ground chevron always follows the hull, never the independent aim direction.
    ctx.save();ctx.translate(px,py);ctx.scale(1,.8);ctx.rotate(p.yaw);
    ctx.beginPath();ctx.moveTo(.67*s,-.15*s);ctx.lineTo(.78*s,0);ctx.lineTo(.67*s,.15*s);
    ctx.lineWidth=6;ctx.strokeStyle='#16333780';ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle='#fff4cc';ctx.stroke();ctx.restore();

    for(const f of g.foes){
      const boss=f.kind==='boss';
      const [x,y]=project(f.x,f.z,boss?2.26:f.kind==='moth'?1.68:1.3);
      const w=boss?Math.min(165,1.9*s):Math.max(46,s*.8);
      ctx.fillStyle=ink;ctx.fillRect(x-w/2-2,y-2,w+4,12);
      ctx.fillStyle=f.stun?mint:coral;ctx.fillRect(x-w/2,y,w*f.hp/f.max,5);
      ctx.fillStyle=gold;ctx.fillRect(x-w/2,y+6,w*f.stagger/f.limit,2);
      if(boss||f.stun)tag(x,y-17,f.stun?'失衡':'司潮者 · 长鸣',f.stun?mint:gold);
    }
    for(const b of g.balls){
      const [x,y]=project(b.x,b.z,.43);
      ctx.shadowColor='#48fcef';ctx.shadowBlur=10;
      disk(x,y,.095*s,mint);disk(x,y,.055*s,'#ffface');ctx.shadowBlur=0;
    }
    for(const f of fx){
      const a=(t-f.start)/f.duration;
      if(a<0||a>1)continue;
      const [x,y]=project(f.x,f.z,f.type==='spark'?.44:.15);
      const wide=f.type==='spark'?.36:f.type==='break'?1.5:.93;
      ctx.globalAlpha=1-a;
      ring(x,y,(.1+a*wide)*s,f.color,3);
      for(let i=0;i<9;i++){
        const v=i*2.4,d=s*(.06+a*wide*(1+i%3*.14));
        disk(x+Math.sin(v)*d,y+Math.cos(v)*d*.8-s*.36*Math.sin(a*Math.PI),s*.038,f.color);
      }
      ctx.globalAlpha=1;
    }
    fx=fx.filter(f=>t-f.start<f.duration);
    if(g.foes.length){
      const f=nearest(g);
      marker(f,f.kind==='boss'?'长鸣':'发条机',project,s);
      if(distance(p,f)>7.25)tag(px,py+s*.65+10,'靠近目标');
    }else for(const b of g.plates.filter(b=>!plateDown(g,b)).slice(0,1))marker(b,b.name+' 板',project,s);
    if(p.invul>40){
      ctx.strokeStyle='rgba(239,87,49,'+(p.invul-40)/35+')';ctx.lineWidth=22;
      ctx.strokeRect(0,0,W,H);
    }
  }
  return {resize,emit,render,reset(){fx=[];}};
}
