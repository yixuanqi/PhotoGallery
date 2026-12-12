import { clamp } from './physics.js';

export function makeCamera() {
  const camera=new THREE.PerspectiveCamera(34,1,.1,165);
  let x=0,y=0,z=0,width=0,angle=0,elevation=0;
  function frame(g,dt,snap=false) {
    const aspect=camera.aspect;
    const portrait=aspect<.9;
    const p=g.player;
    const left=Math.min(g.ducks[2].x-.86,p.x-3.05);
    const right=Math.max(g.ducks[0].x+.9,p.x+3.2);
    const span=right-left;
    const ditch=g.level.id===3;
    const close=ditch && g.crossing && !g.won;
    const minWidth=close?12.5:ditch?18:g.level.id===1?19.1:22.1;
    const lead=portrait?.18:ditch?.72:1.18;
    const aim=clamp((right+left)/2+lead,-12,12);
    const k=snap?1:1-Math.exp(-dt*(close?2.4:4.8));
    x+=((close?.35:g.won && ditch ? 2.21 : aim)-x)*k;
    y+=((close?.34:ditch?1.16:1.65+g.level.height*.34)-y)*k;
    z+=((ditch && !g.crossing?-1.55:0)-z)*k;
    const target=portrait?(close?10.9:11.9):minWidth*Math.max(1,aspect/2);
    width+=(Math.max(target,span+(portrait?2.12:3.3))-width)*k;
    angle+=((close?.08:ditch?-.14:.18)-angle)*k;
    elevation+=((close?.20:ditch && !g.won?.51:portrait?.46:.297)-elevation)*k;
    const distance=width/(2*Math.tan(Math.PI*camera.fov/360)*aspect);
    camera.position.set(x+distance*Math.cos(elevation)*Math.sin(angle),
      y+distance*Math.sin(elevation),z+distance*Math.cos(elevation)*Math.cos(angle));
    camera.lookAt(x,y,z);
  }
  return {camera,frame};
}
