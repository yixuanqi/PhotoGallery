// Metres, radians and seconds. Yaw zero looks down +Z. Only the lens and
// its target are written. Ground and the vehicle are read-only inputs.
import {createCourseFollower,createOrbitReturn,rad,wrap,clamp,blend} from './chase-motion.js';

const HOME = 2.05;
const HEIGHT = 1.05;
const FOV = 50;
const FOCUS = .13;
const LEAD = .94;

export function createChaseRig(lens,target,eye,sight) {
  let pose,heightAt,yaw,course,height,reach,action;
  let distance,offsetYaw,offsetPitch;
  const track=createCourseFollower();
  const orbit=createOrbitReturn();
  lens.camera.fov = FOV;

  function frame(dt) {
    const {x,y,z}=pose;
    const direction=yaw+offsetYaw;
    const scale=distance/HOME;
    const pitch=Math.atan2(HEIGHT-FOCUS,HOME)+offsetPitch;
    const radius=Math.hypot(HOME,HEIGHT-FOCUS)*scale;
    // Physical dolly, with no change to the 50 degree lens or the vehicle.
    // Scale the aim as well, so the landing stays in view.
    const zoom=action?.zoom ?? 0;
    // Preserve closer manual settings. Keep the usual clearance at full push.
    const push=1-Math.max(0,Math.min(.50,1-HOME*.50/distance))*zoom;
    const side=(action?.shift ?? 0)*Math.min(1,scale);
    const arm=radius*Math.cos(pitch)*push;
    // The height follower lags the descending chassis. Lower the whole
    // shot together to leave room for the rear tyres at touchdown.
    const focus=FOCUS-.21*(1-push);
    const lift=focus+radius*Math.sin(pitch)*push;
    const sx=Math.sin(direction), sz=Math.cos(direction);
    eye.x=x-arm*sx+side*sz;
    eye.z=z-arm*sz-side*sx;
    eye.y=Math.max(heightAt(eye.x,eye.z)+.12,height+lift);
    const lead=LEAD*scale*push;
    target.set(x+lead*sx+side*sz,height+focus,z+lead*sz-side*sx);
    reach=sight.resolve?.(pose,eye,target,dt,heightAt) ?? 1;
    // Visibility sweeps the actual displaced eye about the real car. It
    // normally re-centres its aim. Retain its avoidance rotation but cancel
    // re-centring so an inside translation adds no second steering input.
    if(side && sight.getState?.()) {
      const directionAfterSweep=direction+sight.getState().offset;
      target.x=eye.x+(arm+lead)*Math.sin(directionAfterSweep);
      target.z=eye.z+(arm+lead)*Math.cos(directionAfterSweep);
    }
    lens.setPosition(eye);
    lens.lookAt(target);
  }

  function update(next,dt,ground,dragging,actionView) {
    if(!pose || dt<=0) {
      distance=HOME;
      offsetYaw=offsetPitch=0;
      height=next.y;
      yaw=course=next.heading*rad;
      track.reset(yaw);
      orbit.reset();
      sight.reset?.();
      actionView?.reset();
      action=null;
    } else {
      ({yaw,course}=track.advance(next,pose,dt,ground));
      height+=(next.y-height)*blend(dt,.22);
      const braking=next.control?.brake || next.control?.escState==='braking';
      const slowing=(pose.planarSpeed-next.planarSpeed)/dt;
      const stopTime=braking ? (next.planarSpeed-.10)/Math.max(.01,slowing) : null;
      [offsetYaw,offsetPitch]=orbit.advance(yaw,offsetYaw,offsetPitch,dt,dragging,next.planarSpeed>.10,stopTime);
    }
    const manual=dragging || Math.abs(offsetYaw)>.02 || Math.abs(offsetPitch)>.015;
    action=actionView?.advance(next,yaw,manual,Math.max(0,dt));
    pose=next;
    heightAt=ground;
    frame(dt);
  }

  return {
    update,
    rotate(dx,dy) {
      orbit.reset();
      offsetYaw=wrap(offsetYaw+dx);
      offsetPitch=clamp(offsetPitch+dy,-.22,.70);
      frame(0);
    },
    zoom(factor) {
      distance=clamp(distance*factor,.7,3.5);
      frame(0);
    },
    getState() {
      return {action,distance,offsetYaw,offsetPitch,yaw:wrap(yaw),course:wrap(course),reach,visibility:sight.getState?.()};
    }
  };
}
