import { courier } from './courier.js';
import { machines } from './clockwork.js';
import { mold } from './foundry.js';

// Each actor shares immutable geometry, but has its own paint for hit feedback.
// The simulation owns root.position and root.rotation. Aim is a local Y angle.
export function makeModel(kind) {
  const root = new THREE.Group();
  root.name = kind;
  const body = new THREE.Group();
  body.scale.setScalar(.01);
  root.add(body);
  const echo = kind==='ghost';
  const paint = echo
    ? new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,opacity:.46})
    : new THREE.MeshPhongMaterial({vertexColors:true,shininess:18,specular:0x39352c});
  const light = new THREE.MeshBasicMaterial({vertexColors:true});
  function part(key,parent,build,lit=false) {
    const mesh = new THREE.Mesh(mold(key,build),lit?light:paint);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = !lit && !echo;
    parent.add(mesh);
    return mesh;
  }
  const actor = {root,body,part,paint};
  const move = echo || kind==='player' ? courier(actor,echo) : machines[kind](actor);
  let previous;
  function animate(time,speed=0,aim=0,mode='stay',phase='idle') {
    const dt = previous==null?0:Math.min(.1,Math.max(time-previous,0));
    previous=time;
    if(echo) {
      paint.opacity=.48+Math.sin(time*5)*.07;
    } else {
      const warn=phase==='warn';
      paint.color.setHex(phase==='stun'?0x8eb7ca:0xffffff);
      paint.emissive.setHex(phase==='hit'?0xffce93:warn?0xff421c:0x000000);
      paint.emissiveIntensity=warn?.24+Math.sin(time*14)*.12:.72;
      light.color.setHex(phase==='stun'?0x7abbce:0xffffff);
    }
    move(time,speed,aim,mode,phase,dt);
  }
  animate(0);
  return {root,animate};
}
