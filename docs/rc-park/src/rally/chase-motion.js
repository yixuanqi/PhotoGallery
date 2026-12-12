// Horizontal tracking operates on the final line of sight, in radians.
// A world heading can cross the signed seam repeatedly without reversing the boom.
export const rad = Math.PI / 180;
export const wrap = value => Math.atan2(Math.sin(value),Math.cos(value));
export const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
export const blend = (dt,tau) => -Math.expm1(-dt/tau);

const maxRate = 74.8*rad;
const maxAcceleration = 296*rad;
const normalRate = 56*rad;

// A discrete stopping envelope. Including this step, n equal decrements cover
// dt * (n * initialRate - step * n * (n-1)/2) before coming to rest.
export function nextRate(rate,error,dt,limit) {
  const step = maxAcceleration*dt;
  const n = Math.max(1,Math.ceil(Math.sqrt(.25+2*Math.abs(error)/(dt*step))-.5));
  const brake = Math.abs(error)/(n*dt) + step*(n-1)/2;
  const desired = Math.sign(error)*Math.min(limit,brake);
  return rate + clamp(desired-rate,-step,step);
}

export function createCourseFollower() {
  let excursion, circling, hint, counterTime;
  let lastNose, course, yaw, velocity, trend, command, coast, ceiling;
  return {
    reset(nose) {
      lastNose = course = yaw = nose;
      command = velocity = trend = coast = excursion = hint = counterTime = 0;
      circling=false;
      ceiling = normalRate;
    },
    advance(pose,prev,dt,ground) {
      const {x,z,heading,speed,frontWheels,control} = pose;
      const nose = heading*rad;
      const turn = wrap(nose-lastNose)/dt;
      lastNose = nose;
      trend += (turn-trend)*blend(dt,.12);
      let wanted = nose;
      const dx = x-prev.x, dz = z-prev.z;
      if(speed>.5 && dx*dx+dz*dz>1e-9 && frontWheels.some(w=>w.y-ground(w.x,w.z)<.075)) {
        const slip = wrap(Math.atan2(dx,dz)-nose);
        if(Math.abs(slip)<1.2) wanted += .55*clamp((speed-.5)/1.5,0,1)*slip;
      }
      course += wrap(wanted-course)*blend(dt,.09);
      // Only lead a coherent turn. Neither a slow drift nor a spin should give
      // the camera a second source of yaw outside the rate limiter.
      const wheel=pose.steering||0;
      const steer=control?.steering ?? 0;
      // Suppress the lead briefly when steering opposes the measured turn.
      if(steer*trend < -10*rad) counterTime=.31;
      counterTime=Math.max(0,counterTime-dt);
      const signal=clamp((Math.abs(trend)/rad-10)/60,0,1);
      const preview = clamp(trend*.064*signal + wheel*.90*clamp((speed-.8)/.4,0,1)*Math.min(1,.1+2*Math.abs(steer)),-6*rad,6*rad);
      hint+=(preview*clamp(1-counterTime/.25,0,1)-hint)*blend(dt,.06-.049*Math.abs(steer));
      const error = wrap(course+hint-yaw);
      if(Math.abs(command)>.1 && Math.abs(steer)<.05) {
        coast = .20;
        ceiling = Math.min(51*rad,Math.abs(velocity)+4*rad);
      }
      command = steer;
      // Use the extra yaw budget only on sharp turns. Keep the release cap
      // independent of how fast the target direction continues to change.
      const bend = Math.abs(trend) + clamp(Math.abs(wheel)*2.6-Math.abs(trend)*.6,0,.35);
      const curve = steer*trend < 0 ? 0 : clamp((bend/rad-83)/8,0,1);
      const cruising=normalRate+3.5*rad*clamp((Math.abs(trend)/rad-46)/10,0,1);
      let limit = cruising + curve*(74.5*rad-cruising);
      if(coast>1e-8) {
        limit = ceiling;
        coast -= dt;
      }
      // Count signed turns across ±π. If a long turn outruns the camera,
      // braking toward zero keeps the shortest-path seam from flipping our yaw.
      // The boom still translates with the vehicle. Ordinary hairpins keep tracking.
      if(Math.abs(trend)<35*rad || trend*excursion<0) excursion=0;
      excursion+=turn*dt;
      if(!circling && Math.abs(excursion)>185*rad && Math.abs(error)>43*rad && Math.abs(trend)>59*rad) {
        circling=true;
      }
      if(circling && Math.abs(trend)<49*rad) {
        circling=false;
        excursion=0;
      }
      const quick=Math.max(clamp((Math.abs(steer)-.5)/.5,0,1),clamp((Math.abs(trend)/rad-55)/50,0,.65));
      const gain=3.1+clamp((Math.abs(error)/rad-9)/15,0,1)*.8;
      const desired=circling ? 0 : clamp(error*gain+trend*.42*clamp(1-counterTime/.34,.1,1),-limit,limit);
      const step=maxAcceleration*dt;
      velocity+=clamp((desired-velocity)*blend(dt,counterTime>0 ? .12 : .09-.07*quick),-step,step);
      yaw += velocity*dt;
      return {yaw,course};
    }
  };
}

// The user can orbit directly. Only the automatic return spends this budget.
// Feed the underlying car turn and the return into the same speed envelope.
export function createOrbitReturn() {
  let hold, arc, rate, lastYaw;
  function reset() { hold=0;arc=null;rate=0;lastYaw=null; }
  reset();
  return { reset,
    advance(yaw,azimuth,pitch,dt,dragging,moving,stopTime) {
      const baseRate = lastYaw==null ? 0 : (yaw-lastYaw)/dt;
      lastYaw=yaw;
      if(dragging) { reset();return [azimuth,pitch]; }
      if(!moving) {arc=null;rate=baseRate;return [azimuth,pitch];}
      if(hold<.8-1e-8 || (!arc && !azimuth && !pitch)) {
        hold+=dt;rate=baseRate;return [azimuth,pitch];
      }
      if(stopTime!=null) {
        // An abrupt stop can be faster than the angular stopping time. Slow
        // down on brake input and freeze the remaining angle at standstill.
        const relative=rate-baseRate;
        const slowdown=Math.max(maxAcceleration*dt,Math.abs(relative)*dt/Math.max(dt,stopTime));
        const residual=relative-clamp(relative,-slowdown,slowdown);
        const step=residual*dt;
        const safeStep=step*azimuth<0 && Math.abs(step)<Math.abs(azimuth) ? step : 0;
        rate=baseRate+safeStep/dt;
        arc=null;
        return [azimuth+safeStep,pitch];
      }
      if(!arc) {
        const degrees=Math.hypot(azimuth,pitch)/rad;
        arc={azimuth,pitch,time:0,duration:Math.max(.55,1.5*degrees/74.9,
          Math.sqrt(6*degrees/298),1.5*Math.abs(pitch)/(29*rad))};
      }
      arc.time += dt;
      const t=Math.min(1,arc.time/arc.duration);
      const remaining=1-t*t*(3-2*t);
      const delta=arc.azimuth*remaining-azimuth+baseRate*dt;
      // Follow the smoothstep exactly on a straight. If the car turns during
      // the return, absorb any excess speed into the residual orbit angle.
      const step=maxAcceleration*dt;
      // During a simultaneous bend the nominal return can end with
      // residual angle. Brake in the moving reference frame before merging.
      const desired=t<1 ? clamp(delta/dt,-maxRate,maxRate) :
        clamp(baseRate+nextRate(rate-baseRate,-azimuth,dt,2*maxRate),-maxRate,maxRate);
      rate+=clamp(desired-rate,-step,step);
      const next=azimuth+(rate-baseRate)*dt;
      if(t===1 && Math.abs(next)<1e-7 && Math.abs(rate-baseRate)<1e-7) {arc=null;return [0,0];}
      return [next,arc.pitch*remaining];
    }
  };
}
