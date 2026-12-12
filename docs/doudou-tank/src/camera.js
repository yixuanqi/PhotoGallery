import { clamp } from './physics.js';

export function makeCamera() {
  const camera=new THREE.PerspectiveCamera(34,1,.1,140);
  let x=0,y=0,width=0,angle=0, elevation=0;
  function frame(g,dt,snap=false) {
    const aspect=camera.aspect;
    const portrait=aspect<.9;
    const p=g.player;
    const left=Math.min(g.ducks[2].x-1,p.x-3.2);
    const right=Math.max(g.ducks[0].x+1,p.x+3.3);
    const span=right-left;
    const aim=clamp((right+left)/2+(portrait?.15:1),-8,8);
    const k=snap?1:1-Math.exp(-dt*4.8);
    x+=(aim-x)*k;
    y+=(1.73+g.level.height*.37-y)*k;
    width+=(Math.max(portrait?11.6:22.1,span+4)-width)*k;
    angle+=(.18-angle)*k;
    elevation+=((portrait?.56:.297)-elevation)*k;
    const distance=width/(2*Math.tan(Math.PI*camera.fov/360)*Math.max(aspect,.84));
    camera.position.set(x+distance*Math.cos(elevation)*Math.sin(angle),
      y+distance*Math.sin(elevation),distance*Math.cos(elevation)*Math.cos(angle));
    camera.lookAt(x,y,0);
  }
  return {camera,frame};
}
