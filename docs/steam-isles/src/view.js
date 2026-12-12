import { installInlay } from './world/inlay.js';
import { buildHarbor } from './world/harbor.js';
import { makeModel } from './view/models.js';
import { bollards, clamp } from './drive.js';
import { makeEffects } from './effects.js';

function fixtures(scene) {
  const cap = new THREE.CylinderGeometry(1,1,1,16);
  for(const [r,y,h,c] of [[.58,.06,.12,0x263841],[.55,.13,.04,0xd59243],
    [.36,.36,.45,0x204b52],[.49,.6,.13,0x1a353b],[.44,.68,.04,0xf6bc66],[.3,.71,.05,0x294246]]){
    const mesh=new THREE.InstancedMesh(cap,new THREE.MeshPhongMaterial({color:c}),bollards.length);
    bollards.forEach((p,i)=>mesh.setMatrixAt(i,new THREE.Matrix4().makeScale(r,h,r).setPosition(p.x,y,p.z)));
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

export function makeView(canvas,overlay) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const gl=renderer.getContext(), info=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  const scene=new THREE.Scene();
  const intro=new THREE.PerspectiveCamera(45,1,.05,82);
  const play=new THREE.OrthographicCamera(-9,9,5,-5,.05,95);
  scene.background=new THREE.Color(0xffe3b5);
  scene.fog=new THREE.Fog(0xffe3c5,13,45);
  const sun=new THREE.DirectionalLight(0xffebc9,.91);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.3,far:55});
  sun.shadow.bias=-.0002;sun.shadow.normalBias=.012;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  scene.add(sun,sun.target,new THREE.HemisphereLight(0xfff6e5,0x98b4bb,.74));
  const harbor=buildHarbor(scene);
  const deck=scene.getObjectByName('harbor-deck');
  const inlay=installInlay(scene);
  fixtures(scene);
  const models={};
  for (const name of ['player','ghost','crab','moth','boss']){
    const m=models[name]=makeModel(name);scene.add(m.root);
  }
  const effects=makeEffects(overlay);
  let width=0,height=0,focusX=-10,focusZ=0,scale=1,first=true;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pos=new THREE.Vector3();
  function resize(){
    width=innerWidth;height=innerHeight;
    const dpr=Math.min(devicePixelRatio,1.6,Math.sqrt(2600000/(width*height)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width,height,false);
    intro.aspect=width/height;
    intro.fov=width<height?51:40;
    intro.updateProjectionMatrix();
    const units=Math.max(9.2,9.35*width/height);
    Object.assign(play,{left:-units/2,right:units/2,top:units/2*height/width,bottom:-units/2*height/width});
    play.updateProjectionMatrix();
    scale=width/units;
    effects.resize(width,height);
  }
  const cos=.8, sin=.6;
  function screen(x,z,y=0){
    return [width/2+(x-focusX)*scale,height/2+((z-focusZ)*cos-y*sin)*scale];
  }
  function aim(x,y,p){
    const center=screen(p.x,p.z,.425);
    return Math.atan2((y-center[1])/cos,x-center[0]);
  }
  function update(g,t,delta,cover) {
    if(innerWidth!==width||innerHeight!==height)resize();
    const p=g.p;
    for(const m of Object.values(models))m.root.visible=false;
    function actor(kind,a,phase){
      const m=models[kind];
      m.root.visible=true;
      m.root.position.set(a.x,0,a.z);
      m.root.rotation.y=-a.yaw;
      m.animate(t,a.rolling||0,a.yaw-(a.aim??a.yaw),g.mode,phase);
    }
    actor('player',p,p.invul>51?'hit':'idle');
    if(g.ghost)actor('ghost',g.ghost,'idle');
    for(const f of g.foes)actor(f.kind,f,f.hit?'hit':f.stun?'stun':f.windup?'warn':'idle');
    const cam=cover?intro:play;
    deck.material.color.setHex(cover?0xffffff:0xcfcec9);
    inlay.visible=!cover;
    if(cover){
      const pan=reduced?0:Math.sin(t*.23)*.06;
      const portrait=width<height;
      const dist=portrait?Math.max(1, .55/intro.aspect):Math.max(1,1.48/intro.aspect);
      intro.position.set(-10+(1.25+pan)*dist,.89*dist,2.3*dist);
      pos.set(-10,.31,0);
      intro.lookAt(pos);
      const off=portrait?0:.135*width;
      intro.setViewOffset(width,height,-off,portrait?-height*.21:-height*.135,width,height);
      first=true;
    }else{
      const target=g.plates[0] && g.stage!==3?g.plates.at(-1):g.foes[0];
      const dx=clamp((target?.x??p.x)-p.x,-4,4);
      const dz=clamp((target?.z??p.z)-p.z,-3,3);
      const k=first?1:1-Math.exp(-6*delta);
      focusX+=(p.x+dx*.36-focusX)*k;
      focusZ+=(p.z+dz*.22-focusZ)*k;
      play.position.set(focusX,14.4,focusZ+10.8);
      play.lookAt(focusX,0,focusZ);first=false;
    }
    const cx=cover?-10:focusX,cz=cover?0:focusZ;
    sun.position.set(cx-6,12,cz+5);
    sun.target.position.set(cx,0,cz);
    scene.fog.near=cover?10:24;scene.fog.far=cover?40:51;
    harbor(t);
    renderer.render(scene,cam);
    effects.render(g,screen,scale,t,cover);
  }
  return {update,aim,emit:effects.emit,reset:effects.reset,stats:()=>({gpu,draws:renderer.info.render.calls})};
}
