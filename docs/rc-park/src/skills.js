import { SKILLS, BAY, STOP, LIMIT } from './skill-layout.js';
export { SKILLS } from './skill-layout.js';
export { createSkillMarkers } from './skill-markers.js';

const rad=Math.PI/180;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const signed=(p,g)=>(p.x-g.x)*g.nx+(p.z-g.z)*g.nz;
const across=(p,g)=>(p.x-g.x)*g.nz-(p.z-g.z)*g.nx;
const lerp=(a,b,t)=>a+(b-a)*t;

// The projected body envelope includes overhangs, not just the axle centres.
function support(yaw,nx,nz,car) {
  return Math.abs(nx*Math.sin(yaw)+nz*Math.cos(yaw))*car.length*.5+
    Math.abs(nx*Math.cos(yaw)-nz*Math.sin(yaw))*car.width*.5;
}
function inBox(p,b,car) {
  const dx=support(p.heading*rad,1,0,car), dz=support(p.heading*rad,0,1,car);
  return p.x-dx>=b.minX && p.x+dx<=b.maxX && p.z-dz>=b.minZ && p.z+dz<=b.maxZ;
}
// Use the painted centre line, including the two bend segments. The box is
// checked separately after crossing the entrance, so an overrun stays measurable.
function onDescent(p) {
  const path=SKILLS.descent.path;
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1], [u,v]=path[i];
    const dx=u-x,dz=v-z;
    const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz)));
    if(Math.hypot(p.x-x-t*dx,p.z-z-t*dz)<=1)return true;
  }
  return false;
}
function crossing(before,now,gate,car,reverse) {
  const ref=p=>reverse?{x:p.x-car.length*.5*Math.sin(p.heading*rad),
    z:p.z-car.length*.5*Math.cos(p.heading*rad)}:p;
  const a=ref(before), b=ref(now);
  const d0=signed(a,gate), d1=signed(b,gate);
  if(d0>=0 || d1<0)return null;
  const t=-d0/(d1-d0);
  const yaw=before.heading*rad+t*wrap((now.heading-before.heading)*rad);
  const x=lerp(a.x,b.x,t), z=lerp(a.z,b.z,t);
  const bodyWidth=reverse?car.width*.5*Math.abs(Math.sin(yaw)):support(yaw,gate.nz,-gate.nx,car);
  const clearance=gate.halfWidth-Math.abs(across({x,z},gate))-bodyWidth;
  const sign=reverse?-1:1;
  const forward=sign*now.speed>.001 && sign*(gate.nx*Math.sin(yaw)+gate.nz*Math.cos(yaw))>.18;
  return {x,z,clearance,forward};
}
function initialMetrics(id) {
  switch(id) {
    case 'reverseBay': return {corrections:0,edgeTouches:0,yawErrorDeg:null,centreErrorM:null};
    case 'eight': return {missedLobes:[0,0]};
    case 'circle': return {radiusErrorM:null,speedStdMps:null};
    case 'escapePit': return {reverseM:0,bodyHits:0};
    case 'descent': return {overspeedZones:[],firstBrakeM:null,overrunM:0,bodyHits:0};
  }
}

export function createSkill(mode,car) {
  if(!Object.hasOwn(SKILLS,mode))throw new RangeError('Unknown skill '+mode);
  const {gates,map}=SKILLS[mode];
  let s,prev,stable,edge,backing,lastTick,supported,contact,observed;
  let samples,sumSpeed,sumSquares,sumError,angle;
  function reset(){
    s={mode,status:'ready',step:0,elapsedSeconds:0,distanceM:0,peakSpeedMps:0,contacts:0,
      misses:0,brake:null,reason:null,instruction:gates[0].label,feedback:'',metrics:initialMetrics(mode),passes:[]};
    prev=null; stable=samples=sumSpeed=sumSquares=sumError=angle=0;
    edge=backing=contact=observed=false;
    lastTick=null; supported=true;
    instruct();
  }
  const finished=()=>s.status==='complete'||s.status==='failed';
  function instruct(){
    if(finished())return;
    const label=gates[s.step]?.label;
    if(mode==='descent') s.instruction=label?label+' · 限速 '+LIMIT+' m/s':'整车入框，按住空格停稳';
    else if(mode==='circle'&&s.step===5)s.instruction='在圈外调头，从反方向向前过起线';
    else if(mode==='escapePit')s.instruction=label??'继续前进，整车越线并稳定着地';
    else s.instruction=label??'整车入框停稳 0.5 秒';
  }
  function miss(reason,feedback,fail=false){
    if(s.reason!==reason)s.misses++;
    s.reason=reason;
    s.feedback=feedback;
    if(fail){ s.status='failed'; s.instruction='按 R 重试'; }
  }
  function complete(message) {
    s.status='complete';
    s.reason=null;
    s.instruction='完成 · R 再练一次';
    s.feedback=message;
  }
  function hold(ok,dt,time,message){
    stable=ok?stable+dt:0;
    s.status=stable?'settling':'active';
    if(stable+1e-8>=time)complete(message);
  }
  function pause(){
    stable=0;
    lastTick=null;
    observed=false;
    supported=true;
  }
  // Both axles must have solved contact, even if support changed between control samples.
  function observeSubstep(sample) {
    if(map!=='songxi'||finished())return;
    if(!Number.isInteger(sample?.substep) || lastTick!==null && sample.substep!==lastTick+1 ||
      sample.wheels?.length!==4 || !sample.body) {
      miss('invalid-sample','地面支撑采样中断，本次成绩作废。',true);
      return;
    }
    lastTick=sample.substep;
    const loaded=w=>w?.inContact && w.springRawN>=.05 && w.contactNormal?.y>.05;
    const w=sample.wheels;
    const bodyHit=sample.body.supported;
    if(bodyHit&&!contact)s.metrics.bodyHits++;
    contact=bodyHit;
    supported=supported&&!bodyHit&&(loaded(w[0])||loaded(w[1]))&&(loaded(w[2])||loaded(w[3]));
    observed=true;
  }

  function parking(p,dt){
    const m=s.metrics;
    if(s.step>0) {
      if(p.speed<-.05)backing=true;
      // A service-brake impulse can momentarily reverse the measured velocity.
      if(backing&&p.speed>.08&&p.control?.throttle>0&&!p.control.brake){
        m.corrections++; backing=false;
      }
      const atEdge=p.x<BAY.maxX&&p.x>BAY.minX&&
        Math.abs(p.z-1)+support(p.heading*rad,0,1,car)>(BAY.maxZ-BAY.minZ)/2;
      if(atEdge&&!edge)m.edgeTouches++;
      edge=atEdge;
    }
    if(s.step<2)return;
    m.yawErrorDeg=Math.abs(wrap((p.heading-90)*rad))/rad;
    m.centreErrorM=Math.hypot(p.x+2,p.z-1);
    if(p.x-car.length*.5*Math.sin(p.heading*rad)>BAY.maxX){
      s.step=1; s.passes.length=1; stable=0; s.status='active';
      return;
    }
    const inside=inBox(p,BAY,car);
    if(!inside&&p.planarSpeed<.08)s.feedback='车身还在框外，轻点油门修正。';
    else if(m.yawErrorDeg>25)s.feedback='车身偏斜，向前拉直再倒入。';
    else s.feedback='';
    hold(inside&&m.yawErrorDeg<=25&&p.planarSpeed<.08&&Math.abs(p.yawRate)<.15,dt,.5,
      '偏角 '+m.yawErrorDeg.toFixed(1)+'° · 前进修正 '+m.corrections+' 次 · 擦边 '+m.edgeTouches+' 次');
  }
  function invalidateLoop(loop,reason,message) {
    if(mode==='eight')s.metrics.missedLobes[loop]++;
    s.step=loop*(mode==='eight'?4:5);
    s.passes.length=s.step;
    angle=0;
    miss(reason,message);
  }
  function loops(p){
    const circle=mode==='circle';
    if(s.step===0 || circle&&s.step===5)return;
    const lap=s.step>(circle?5:4)?1:0;
    const centre=circle?0:lap?-1.8:1.8;
    const r=Math.hypot(p.x-centre,p.z-1);
    const yaw=p.heading*rad;
    const reach=support(yaw,(p.x-centre)/r,(p.z-1)/r,car);
    if(!Number.isFinite(reach)|| r-reach<(circle?.96:.32) || r+reach>(circle?2.64:2.66)) {
      invalidateLoop(lap,'cut','车身偏离圆环。回到金色线重走本圈。');
      return;
    }
    const polar=point=>Math.atan2(point.z-1,point.x-centre);
    const wanted=(lap?-1:1)*(circle?1:-1);
    angle+=wanted*wrap(polar(p)-polar(prev));
    if(angle<-.28||p.speed<-.12) {
      invalidateLoop(lap,'wrong-way','方向相反。调头后向前过金色线。');
      return;
    }
    if(!circle)return;
    samples++;
    sumError+=Math.abs(r-1.8);
    sumSpeed+=p.planarSpeed;
    sumSquares+=p.planarSpeed*p.planarSpeed;
    s.metrics.radiusErrorM=sumError/samples;
    s.metrics.speedStdMps=Math.sqrt(Math.max(0,sumSquares/samples-(sumSpeed/samples)**2));
  }

  function hill(p,dt,moved,grounded) {
    const m=s.metrics;
    if(mode==='escapePit'){
      if(p.speed<-.01)m.reverseM+=moved;
      if(s.step===gates.length){
        const clear=p.x+support(p.heading*rad,1,0,car)<=gates.at(-1).x;
        hold(clear&&grounded&&Math.abs(p.z-12)<1.2&&p.y>.16,dt,.2,
          '倒退 '+m.reverseM.toFixed(2)+' m · 触底 '+m.bodyHits+' 次');
      }
    } else {
      if(m.firstBrakeM===null && (p.control?.brake||p.control?.escState==='braking'))m.firstBrakeM=s.distanceM;
      if(s.step>0&&s.step<gates.length&&!onDescent(p)){
        miss('off-course','车身中心越过白色边线。回到起点，弯前提早减速。',true);
      } else if(s.step && p.planarSpeed>LIMIT) {
        m.overspeedZones.push(s.step);
        miss('speed','第 '+s.step+' 段达到 '+p.planarSpeed.toFixed(2)+' m/s，下次提前收油。',true);
      } else if(s.step===gates.length) {
        m.overrunM=Math.max(0,p.z+support(p.heading*rad,0,1,car)-STOP.maxZ);
        if(m.overrunM>0)miss('overrun','超出停车框 '+m.overrunM.toFixed(2)+' m，下次提早制动。',true);
        else hold(grounded&&inBox(p,STOP,car)&&p.control?.brake&&p.planarSpeed<.08&&Math.abs(p.yawRate)<.15,
          dt,.35,'峰值 '+s.peakSpeedMps.toFixed(2)+' m/s · 首刹 '+(m.firstBrakeM??s.distanceM).toFixed(2)+' m');
      }
    }
  }

  function pass(p,grounded) {
    const gate=gates[s.step];
    if(!prev||!gate)return;
    const reverse=mode==='reverseBay'&&s.step===1;
    const hit=crossing(prev,p,gate,car,reverse);
    if(!hit)return;
    // An infinite gate plane also cuts the opposite side of a circle.
    if((mode==='eight'||mode==='circle')&&hit.clearance< -1)return;
    if(!hit.forward||hit.clearance<0) {
      if(mode==='eight')s.metrics.missedLobes[s.step>4?1:0]++;
      miss('missed-gate',!hit.forward?(reverse?'先将车尾朝向车位，再用 S 倒车。':'请向前过线。'):
        '车身越出横线，退回这道线前重试。',mode==='descent');
      return;
    }
    if(map==='songxi'&&!grounded){
      miss('unsupported','过线时车轴未稳定着地。退回线前重试。',mode==='descent');
      return;
    }
    if((mode==='circle'&&(s.step===4||s.step===9)&&angle<Math.PI*1.83)||
       (mode==='eight'&&(s.step===4||s.step===8)&&angle<Math.PI*1.56))return;
    s.passes.push({...hit,time:s.elapsedSeconds,speed:p.planarSpeed});
    s.step++;
    s.feedback=''; s.reason=null;
    if(mode==='circle'&&s.step%5===1||mode==='eight'&&(s.step===1||s.step===5))angle=0;
    if(s.step===gates.length){
      if(mode==='eight')complete('两圈已通过 · 漏区 '+s.misses+' 次');
      if(mode==='circle')complete('平均半径偏差 '+s.metrics.radiusErrorM.toFixed(2)+
        ' m · 速度标准差 '+s.metrics.speedStdMps.toFixed(2)+' m/s');
    }
  }

  function update(p,dt) {
    if(finished()||!(Number.isFinite(dt)&&dt>0))return;
    const grounded=observed&&supported;
    observed=false;
    supported=true;
    if(!p||![p.x,p.z,p.heading,p.speed,p.planarSpeed,p.yawRate].every(Number.isFinite)) {
      miss('invalid-pose','车辆位姿缺失，本次成绩作废。',true);
      return;
    }
    const moved=prev?Math.hypot(p.x-prev.x,p.z-prev.z):0;
    if(s.status==='ready'&&(p.planarSpeed>=.04||moved>.002))s.status='active';
    if(s.status!=='ready') {
      s.elapsedSeconds+=dt;
      s.distanceM+=moved;
      s.peakSpeedMps=Math.max(s.peakSpeedMps,p.planarSpeed);
      if(mode==='eight'||mode==='circle')loops(p);
      pass(p,grounded);
      if(!finished()){
        if(mode==='reverseBay')parking(p,dt);
        if(map==='songxi')hill(p,dt,moved,grounded);
      }
      instruct();
    }
    prev=p;
  }
  reset();
  return {
    reset,pause,update,observeSubstep,
    touch(){ if(!finished())s.contacts++; },
    getState(){
      const metrics={...s.metrics};
      for(const name of ['overspeedZones','missedLobes'])if(metrics[name])metrics[name]=[...metrics[name]];
      return {...s,metrics,passes:s.passes.map(point=>({...point}))};
    }
  };
}
