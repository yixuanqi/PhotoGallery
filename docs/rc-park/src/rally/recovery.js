// Manual marshal for the Songxi rally. Observe only; never change physics during
// a Bullet callback. The session invalidates scoring before moving the player.
const toRad=Math.PI/180;

// Sweep the entire upright footprint down to the proposed parking surface.
// A single central ray can miss a fence post, wing or roadside rock. The
// overturned car is dynamic and cannot obstruct its own landing.
function occupied(system,pc,{x,y,z,yaw}) {
  const A=globalThis.Ammo;
  const half=new A.btVector3(.18,.14,.26);
  const box=new A.btBoxShape(half);
  // Probe below the workshop roof. A sweep from the sky would wrongly
  // disallow the entire open bay even when there is metres of headroom.
  const start=new A.btVector3(x,y+.86,z),end=new A.btVector3(x,y+.065,z);
  const q=new A.btQuaternion(0,Math.sin(yaw*toRad/2),0,Math.cos(yaw*toRad/2));
  const from=new A.btTransform(),to=new A.btTransform();
  const hit=new A.ClosestConvexResultCallback(start,end);
  try {
    box.setMargin(.001);
    from.setIdentity();from.setOrigin(start);from.setRotation(q);
    to.setIdentity();to.setOrigin(end);to.setRotation(q);
    hit.set_m_collisionFilterGroup(pc.BODYGROUP_DYNAMIC);
    hit.set_m_collisionFilterMask(pc.BODYGROUP_STATIC);
    system.dynamicsWorld.convexSweepTest(box,from,to,hit,0);
    return hit.hasHit();
  } finally {
    for(const object of [hit,to,from,q,end,start,box,half]) A.destroy(object);
  }
}

// Stay on the same side of each nearby timing plane, including the entry
// plane of a rolling start. A clear point from before a crash can be beyond
// a gate if the player tumbled backwards.
function crossesGate(stage,a,b) {
  return stage.gates.some(g=>{
    const da=(a.x-g.x)*g.dx+(a.z-g.z)*g.dz;
    const db=(b.x-g.x)*g.dx+(b.z-g.z)*g.dz;
    if(da*db>0 || da===db) return false;
    const f=da/(da-db);
    return Math.hypot(a.x+(b.x-a.x)*f-g.x,a.z+(b.z-a.z)*f-g.z)<2;
  });
}

export function createRecovery({stage,heightAt,system,pc,blocked=p=>occupied(system,pc,p)}) {
  let pose,lastStep,settled,unsupported,grounded;
  const history=[];
  function reset() {
    pose=null;
    lastStep=null;
    settled=unsupported=grounded=0;
    history.length=0;
  }
  reset();

  function observe({body,wheels,dt,substep}) {
    const {position:p,rotation:q,linearVelocity:v,angularVelocity:w}=body;
    if(lastStep!==null && substep!==lastStep+1) reset();
    lastStep=substep;
    const up=1-2*(q.x*q.x+q.z*q.z);
    const supported=body.supported || wheels.some(t=>t.inContact);
    // Wait for a supported roll of about 70 degrees or more, including a
    // wedged side. Brief contact loss on a rocking shell pauses the timer;
    // the key always requires support on the latest physics sample.
    pose=null;
    if(up<.35 && Math.hypot(v.x,v.y,v.z)<.75 && Math.hypot(w.x,w.y,w.z)<2.5) {
      unsupported=supported?0:unsupported+dt;
      if(unsupported>.05) settled=0;
      if(supported) settled+=dt;
    } else settled=unsupported=0;

    grounded=up>.85 && !body.supported && wheels.every(t=>t.inContact)?grounded+dt:0;
    if(grounded<.06 && !(supported && settled>=.30)) return;
    const dx=2*(q.x*q.z+q.w*q.y),dz=1-2*(q.x*q.x+q.y*q.y);
    const yaw=Math.hypot(dx,dz)>.2?Math.atan2(dx,dz)/toRad:history[0]?.yaw??stage.spawn.yaw;
    if(!Number.isFinite(p.x+p.z+yaw)) return;
    if(grounded>=.06) {
      // Retain only proven wheel-supported locations, not samples in flight.
      const prior=history[0];
      if(!prior || Math.hypot(p.x-prior.x,p.z-prior.z)>.25) {
        history.unshift({x:p.x,z:p.z,yaw});
        if(history.length>16) history.pop();
      }
    } else pose={x:p.x,z:p.z,yaw};
  }

  function landing({x,z,yaw}) {
    // The playfield ends at ±48/36 m. The footprint diagonal and perimeter
    // collider need 0.36 m beyond the centre even when parked at an angle.
    if(Math.abs(x)>47.64 || Math.abs(z)>35.64) return null;
    const c=Math.cos(yaw*toRad),s=Math.sin(yaw*toRad);
    let hi=-Infinity,lo=Infinity;
    for(let i=-2;i<=2;i++) for(let j=-3;j<=3;j++) {
      const a=i*.09,b=j*.26/3;
      const h=heightAt(x+c*a+s*b,z-s*a+c*b);
      lo=Math.min(lo,h);hi=Math.max(hi,h);
    }
    // Reject sharp lips. Use the same spawn clearance as all three grids
    // above the highest local point so no tyre starts inside the slope.
    if(!(hi-lo<=.10)) return null;
    const target={x,y:hi+.082,z,yaw};
    return blocked(target)?null:target;
  }

  function take() {
    if(!pose) return null;
    let target=landing(pose);
    // First try the last safe approach. Limit the distance to avoid
    // returning across the park when a vehicle tumbles far off course.
    for(const point of history) {
      if(target) break;
      if(Math.hypot(point.x-pose.x,point.z-pose.z)<=4 && !crossesGate(stage,pose,point))
        target=landing(point);
    }
    if(!target) {
      // At a fence or on a ramp there may be no useful recent wheel sample.
      // Search laterally and backwards only, relative to the approach.
      const a=(history[0]?.yaw??pose.yaw)*toRad;
      const c=Math.cos(a),s=Math.sin(a);
      search: for(const r of [.35,.7,1.05,1.4]) for(const k of [0,-1,1,-2,2]) {
        const back=r*Math.cos(k*Math.PI/4),side=r*Math.sin(k*Math.PI/4);
        const p={x:pose.x-s*back+c*side,z:pose.z-c*back-s*side,yaw:pose.yaw};
        if(!crossesGate(stage,pose,p)) target=landing(p);
        if(target) break search;
      }
    }
    if(target) reset();
    return target;
  }
  return {observe,take,reset,get ready(){return !!pose;}};
}
