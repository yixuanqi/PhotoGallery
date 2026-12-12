// Live framing only. Bullet and the course clock never read any of these values.
import {clamp,rad,wrap} from './chase-motion.js';
export const viewKey='rc.rally.view.v1';
export function readPreferences(storage){
  let saved;
  try { saved=JSON.parse(storage?.getItem(viewKey)); } catch { /* storage is optional */ }
  return {turn:saved?.turn!==false,jump:saved?.jump!==false};
}

// Exact critically damped response for a fixed goal. Retain the velocity on
// A/D reversal and touchdown instead of restarting a tween on every change.
function spring(){
  let x=0,rate=0;
  return {
    reset(){x=rate=0;},
    follow(goal,w,dt){
      const error=x-goal, c=rate+w*error, decay=Math.exp(-w*dt);
      x=goal+(error+c*dt)*decay;
      rate=(rate-w*c*dt)*decay;
      if(Math.abs(x-goal)<.0002 && Math.abs(rate)<.0016) {x=goal;rate=0;}
      return x;
    }
  };
}

export function createActionView(preferences={turn:true,jump:true}){
  const slide=spring(),dolly=spring();
  let flight,air,land,settled,approach,ground,launched,age,contact,stable,up;
  function reset(){
    flight=air=land=settled=ground=age=0;
    contact=4; approach=launched=false;stable=up=true;
    slide.reset();dolly.reset();
  }
  reset();

  // 120 Hz. Only the authored jump lane gives advance notice. Elsewhere
  // require a measured upward departure after a supported run-in.
  function observe({body:b,wheels}){
    const {position:p,linearVelocity:v,rotation:q,angularVelocity:r}=b;
    up=1-2*(q.x*q.x+q.z*q.z)>.63 && !b.supported;
    const speed=Math.hypot(v.x,v.z);
    contact=0;
    for(const w of wheels) if(w.inContact) contact++;
    const eta=(p.z-15.4)/-v.z;
    approach=up && v.z < -2.15 && eta>0 && eta<.57 &&
      Math.abs(p.x+20)<.76 && Math.abs(p.x+20+v.x*eta)<.59 && Math.abs(r.y)<1.15;
    stable=up && contact===4 && Math.abs(v.y)<.45 && Math.hypot(r.x,r.z)<.70;
    // Short gaps during touchdown share the same shot. Bound every phase,
    // even if the RC car flips or comes to rest on two wheels.
    if(land){
      land++;
      settled=stable?settled+1:0;
      if((land>=36 && settled>=12) || land>=88 || !up)land=settled=flight=0;
    }else if(flight){
      if(!up || ++age>165)flight=0;
      else if(!contact)flight=2;
      else if(flight===2)land=1;
      else if(age>34 || (age>6 && v.y<.06 && contact===4))flight=0;
    }else if(approach && v.y>.28) {
      flight=contact?1:2;
      age=0;
    }
    if(contact>=3 && up)ground++;else if(contact)ground=Math.max(0,ground-1);
    if(!contact){
      if(!air)launched=up && ground>=8 && v.y>.35 && speed>1.45;
      air++;
      if(air>=5 && launched && !flight && up) {flight=2;age=0;}
      if(air>15)ground=0;
    }else{air=0;launched=false;}
  }

  function advance(pose,yaw,manual,dt){
    const {speed,heading,steering=0,yawRate=0}=pose;
    const lag=Math.abs(wrap(heading*rad-yaw));
    const automatic=!manual && up && speed>.35;
    let weight=0;
    if(preferences.jump && automatic && lag<.82) {
      if(flight)weight=1;
      else if(approach && ground>=12)weight=.50;
    }
    const zoom=clamp(dolly.follow(weight,weight?9.1:7.3,dt),0,1);
    let goal=0;
    if(automatic && preferences.turn && contact>=2 && steering*yawRate>0) {
      const steer=clamp((Math.abs(steering)-.016)/.108,0,1);
      const bend=clamp((Math.abs(yawRate)-.12)/.93,0,1);
      goal=Math.sign(yawRate)*.23*Math.min(steer,bend)*
        clamp((speed-.45)/1.15,0,1)*(1-zoom);
    }
    // Reduce translation as the car gets broadside, leaving the rear axle
    // visible. Filter the goal including its angle weight so coming around
    // again during a long turn cannot reapply the entire offset in one frame.
    const t=clamp((.425-lag)/.225,0,1);
    const shift=slide.follow(goal*t*t*(3-2*t),10,dt);
    return {shift,zoom,airborne:air>0 && up,phase:land?'landing':flight===2?'flight':flight?'takeoff':
      weight?'approach':zoom>.001?'return':'road',turnEnabled:preferences.turn,jumpEnabled:preferences.jump};
  }
  return {reset,observe,advance};
}
