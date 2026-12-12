import { createTank } from './tank.js';
import { createDuck } from './ducks.js';
import { garden } from './garden.js';
import { creek } from './creek.js';
import { meadow } from './meadow.js';
import { bridge } from './bridge.js';
import { makeCamera } from './camera.js';

export function createView(canvas) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const {camera,frame}=makeCamera();
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xd8eff6);
  scene.fog=new THREE.Fog(0xfff7df,21,63);
  scene.add(new THREE.HemisphereLight(0xfffdf2,0xffdeb6,.56));
  const sun=new THREE.DirectionalLight(0xffedda,.535);
  sun.position.set(-15,32,14);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{near:3,far:85,left:-21,right:21,top:16,bottom:-16});
  sun.shadow.bias=-.0003;
  sun.shadow.normalBias=.022;
  scene.add(sun,sun.target);
  const tank=createTank(),ducks=[0,1,2].map(createDuck);
  scene.add(tank.root,...ducks.map(d=>d.root));
  const worlds=new Map();
  let current,reset=true;
  function build(level) {
    const root=new THREE.Group();
    const animate=meadow(root,level);
    const mechanism=level.id===3?creek(root,level):bridge(root,level);
    const grass=level.id===1?garden(root,level):null;
    return {root,animate,mechanism,grass,level};
  }
  function resize() {
    const w=innerWidth,h=innerHeight;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    renderer.setSize(w,h);
    reset=true;
  }
  resize();
  window.addEventListener('resize',resize);
  function render(g,dt) {
    if(current?.level!==g.level) {
      if(current)scene.remove(current.root);
      if(!worlds.has(g.level))worlds.set(g.level,build(g.level));
      current=worlds.get(g.level);
      scene.add(current.root);
      reset=true;
    }
    current.animate(g.time);
    current.mechanism(g,dt);
    current.grass?.(g,dt);
    tank.update(g.player,g.time,dt);
    ducks.forEach((d,i)=>d.update(g.ducks[i],g.time,dt));
    frame(g,dt,reset);
    reset=false;
    renderer.render(scene,camera);
  }
  return {render,stats:()=>({...renderer.info.render,...renderer.info.memory})};
}
