import { add,batch,group,mat as M } from './kit.js';
import { planks } from './bridge.js';
import { home } from './home.js';
import { flowers } from './meadow.js';

export function creek(scene,l) {
  const world=group(scene);
  const slope=planks(scene,-5.1,-.70,-3.47,5.1,5.27,11);
  slope.rotation.z=-Math.atan(l.height/5.1);
  slope.scale.x=1/Math.cos(slope.rotation.z);
  // The raised path is only a duck wide. The flared apron below it guides
  // the tracks toward the two level stone sills.
  add(world,'box',M.stairMoss,-.035,-1.83,-2,5.03,.82,8.18);
  for(let i=0;i<7;i++) {
    add(world,'box',M.stairStone,-2.08+i*.69,-1.437,-2,.63,.05,7.81);
  }
  for(const s of [-1,1]) {
    for(let j=0;j<3;j++) {
      add(world,'box',M.stairMoss,s*(l.edge+.38),-.36-.51*j,1.18,.76,.48,2.68);
    }
    add(world,'box',M.stairStone,s*(l.edge+.45),-.1,1.21,.9,.24,2.57);
    add(world,'box',M.woodWarm,s*(l.edge+.26),-.156,2.56,.39,.27,.135);
    add(world,'post',M.accentYellow,s*(l.edge+.25),-.15,2.65,.071,.05,.071,0,Math.PI/2);
    for(let i=0;i<7;i++)flowers(world,s*(l.edge+.74+i*.43),2.7+Math.sin(i)*.26,i%2?M.bright:M.blush,.87);
  }
  // Whitewashed kerb, matching the cream strip on the tank's back.
  for(let j=0;j<4;j++){
    add(world,'box',M.hullCream,-3.85-j*.98,.014,1.22,.92,.055,.86);
  }
  add(world,'box',M.hullCream,3.4,.014,1.22,.94,.055,.86);
  for(let j=0;j<5;j++) {
    add(world,'oval',M.treeFoliage2,-6.15+j*.72,.18,-.52,.57,.53-j*.056,.38);
    flowers(world,-6.12+j*.72,-.27,j%2?M.hullCream:M.blush,1,.28);
  }
  for(let i=0;i<3;i++) {
    const x=-6.99+i*1.67;
    for(const s of [-1,1]) {
      add(world,'box',M.hullCream,x,-(x+7.65)*l.height/5.1+.049,-3.53+s*.25,.19,.05,.71,-.265,0,-s*.65);
    }
  }
  batch(world);
  const light=home(scene);
  // The returning ducklings together press the brass doorstep. Its
  // counterweight lifts their friend back to the bank.
  const step=planks(scene,4.69,.12,1.22,3.32,1.23,6);
  const lift=planks(scene,0,-1.4,0,4.89,3.96,9);
  const riser=group(scene,0,-1.82,0);
  for(const s of [-1,1]) for(const r of [-1,1])
    add(riser,'post',M.accentYellow,s*1.9,.5,r*1.63,.16,1,.16);
  batch(riser);
  let lowering=0;
  return (g,dt)=>{
    const arrived=g.ducks.filter(d=>d.x>l.edge+.42).length;
    lowering+=(arrived/3-lowering)*(1-Math.exp(-dt*4));
    step.position.y=.122-.11*lowering;
    lift.position.y=-l.height+.025+g.lift;
    riser.scale.y=.4+g.lift;
    light(g,dt);
  };
}
