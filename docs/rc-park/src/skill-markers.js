import { SKILLS } from './skill-layout.js';

// Paint follows the same surface that the wheels sample. It has no collider.
// Each paint colour is one mesh; only the next crossbar changes material.
export function createSkillMarkers(pc, app, parent, heightAt) {
  const palette = ['#fff0ce','#147465','#d99e4b','#ffd03e','#544338','#f9fbf7'].map((hex,i)=>{
    const paint=new pc.StandardMaterial();
    paint.diffuse=new pc.Color().fromString(hex);
    if(i===3) paint.emissive=new pc.Color(.38,.18,.01);
    paint.gloss=.02;
    paint.cull=pc.CULLFACE_NONE;
    paint.update();
    return paint;
  });
  const drawings=new Map();
  let active;
  function build(id) {
    const layout=SKILLS[id];
    const ground=layout.map==='songxi'?heightAt:()=>0;
    const group=new pc.Entity('Course paint · '+id,app);
    parent.addChild(group);
    const batches=new Map();
    function line(x,z,u,v,width,colour,raise=.004) {
      if(!batches.has(colour)) batches.set(colour, {positions:[],indices:[]});
      const {positions,indices}=batches.get(colour);
      const dx=u-x,dz=v-z,length=Math.hypot(dx,dz);
      if(length<1e-6)return;
      const count=layout.map==='songxi'?Math.ceil(length/.12):1;
      for(let i=0;i<=count;i++) {
        const index=positions.length/3;
        for(const side of [-1,1]) {
          const xx=x+i/count*dx+side*width*.5*dz/length;
          const zz=z+i/count*dz-side*width*.5*dx/length;
          positions.push(xx,ground(xx,zz)+raise,zz);
        }
        if(i) indices.push(index-2,index-1,index,index,index-1,index+1);
      }
    }
    function crossbar(gate,width,colour,raise) {
      const {x,z,nx,nz,halfWidth:r}=gate;
      line(x-r*nz,z+r*nx,x+r*nz,z-r*nx,width,colour,raise);
    }
    const {path,box}=layout;
    for(let i=1;i<path.length;i++) {
      const [x,z]=path[i-1], [u,v]=path[i];
      const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
      const start=id==='eight'&&i<=path.length/2;
      if(layout.map==='songxi'||id==='reverseBay') {
        const r=id==='reverseBay'?.49:1;
        for(const side of [-r,r]){
          const ox=side*dz/len,oz=-side*dx/len;
          line(x+ox,z+oz,u+ox,v+oz,.045,0,.008);
        }
      } else {
        line(x,z,u,v,.105,4);
        line(x,z,u,v,.061,start?1:0,.006);
      }
    }
    if(box) {
      const {minX:a,maxX:b,minZ:c,maxZ:d}=box;
      for(const x of [a,b]) line(x,c,x,d,.069,0,.01);
      for(const z of [c,d]) line(a,z,b,z,.069,0,.01);
      const x=(a+b)/2,z=(c+d)/2;
      line(x-.15,z,x+.15,z,.038,0,.009);
      line(x,z-.15,x,z+.15,.038,0,.009);
    }
    // Flat bullseyes stay put, unlike the movable cones in the slalom.
    for(const [index,[x,z]] of (layout.centres??[]).entries()) {
      for(let i=0;i<32;i++) {
        const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
        for(const [r,width,colour] of [[.30,.036,4],[.18,.15,index?0:1]]) {
          line(x+r*Math.cos(a),z+r*Math.sin(a),x+r*Math.cos(b),z+r*Math.sin(b),width,colour);
        }
      }
    }
    let gates=layout.gates;
    if(id==='circle') gates=gates.slice(0,4);
    if(id==='eight') gates=gates.filter((_,index)=>index===0||index%4);
    const handles=new Map();
    for(const gate of gates) {
      crossbar(gate,.151,4,.011);
      crossbar(gate,.109,gate,.014);
    }
    for(const [colour,{positions,indices}] of batches) {
      const mesh=new pc.Mesh(app.graphicsDevice);
      mesh.setPositions(positions);
      mesh.setNormals(positions.map((_,i)=>i%3===1?1:0));
      mesh.setIndices(indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const fixed=typeof colour==='number';
      const instance=new pc.MeshInstance(mesh,palette[fixed?colour:5]);
      const entity=new pc.Entity(fixed?'Driving guide':'Scoring stripe',app);
      entity.addComponent('render',{meshInstances:[instance],castShadows:false});
      group.addChild(entity);
      if(!fixed) handles.set(colour,instance);
    }
    const order=layout.gates.map(gate=>gates.find(ref=>Math.hypot(ref.x-gate.x,ref.z-gate.z)<.001));
    return {group,handles,order};
  }
  function update(session) {
    if(!active||active.step===session.step)return;
    active.step=session.step;
    for(const [gate,instance] of active.handles)
      instance.material=palette[gate===active.order[session.step]?3:5];
  }
  return {
    update,
    setActive(id) {
      if(active) active.group.enabled=false;
      active=null;
      if(!Object.hasOwn(SKILLS,id))return;
      if(!drawings.has(id))drawings.set(id,build(id));
      active=drawings.get(id);
      active.group.enabled=true;
      update({step:0});
    }
  };
}
