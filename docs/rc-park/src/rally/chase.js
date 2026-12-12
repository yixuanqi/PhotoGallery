// Metres, radians and seconds. Yaw zero looks down +Z. Only the lens and
// its target are written. Ground and the vehicle are read-only inputs.
import {createCourseFollower,createOrbitReturn,rad,wrap,clamp,blend} from './chase-motion.js';

const HOME = 2.05;
const HEIGHT = 1.05;
const FOV = 50;
const FOCUS = .13;
const LEAD = .94;

export function createChaseRig(lens,target,eye,sight) {
  let pose,heightAt,yaw,course,height,reach;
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
    const arm=radius*Math.cos(pitch);
    const lift=FOCUS+radius*Math.sin(pitch);
    const sx=Math.sin(direction), sz=Math.cos(direction);
    eye.x=x-arm*sx;
    eye.z=z-arm*sz;
    eye.y=Math.max(heightAt(eye.x,eye.z)+.12,height+lift);
    const lead=LEAD*scale;
    target.set(x+lead*sx,height+FOCUS,z+lead*sz);
    reach=sight.resolve?.(pose,eye,target,dt,heightAt) ?? 1;
    lens.setPosition(eye);
    lens.lookAt(target);
  }

  function update(next,dt,ground,dragging) {
    if(!pose || dt<=0) {
      distance=HOME;
      offsetYaw=offsetPitch=0;
      height=next.y;
      yaw=course=next.heading*rad;
      track.reset(yaw);
      orbit.reset();
      sight.reset?.();
    } else {
      ({yaw,course}=track.advance(next,pose,dt,ground));
      height+=(next.y-height)*blend(dt,.22);
      const braking=next.control?.brake || next.control?.escState==='braking';
      const slowing=(pose.planarSpeed-next.planarSpeed)/dt;
      const stopTime=braking ? (next.planarSpeed-.10)/Math.max(.01,slowing) : null;
      [offsetYaw,offsetPitch]=orbit.advance(yaw,offsetYaw,offsetPitch,dt,dragging,next.planarSpeed>.10,stopTime);
    }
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
      return {distance,offsetYaw,offsetPitch,yaw:wrap(yaw),course:wrap(course),reach,visibility:sight.getState?.()};
    }
  };
}
