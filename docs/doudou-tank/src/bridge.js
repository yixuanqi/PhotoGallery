import { add, group, mat as M, batch } from './kit.js';

function planks(parent,x,y,z,length,width,count) {
  const deck=group(parent,x,y,z);
  const step=length/count;
  for(let i=0;i<count;i++) {
    const x=step*(i+.5)-length/2;
    add(deck,'box',i%3===1?M.woodWarm:M.boards,x,-.1,0,step-.026,.2,width);
    for(const side of [-1,1])add(deck,'post',M.trackShoe,x,.004,side*(width/2-.21),.045,.022,.045);
  }
  for(const side of [-1,1]) {
    const rail=side*(width/2-.14);
    add(deck,'box',M.brown,0,-.32,rail,length,.26,.21);
    add(deck,'box',M.accentYellow,0,-.2,rail,length,.042,.24);
    for(const end of [-1,1]) {
      add(deck,'box',M.accentCoral,end*(length/2-.14),-.122,rail,.28,.26,.31);
    }
  }
  return batch(deck);
}
export function bridge(scene,l) {
  const {edge:e,base:b,lane:z,island:r,height:h}=l;
  const pivot=group(scene,0,h,0);
  const rear=planks(pivot,0,0,b,e*2,4.68,22);
  const fixed=group(scene);
  const feet=[];
  for(const s of [-1,1]) {
    const wing=planks(scene,s*(e+r)/2,h,z,e-r,2.16,8);
    const apron=planks(scene,s*(e+1.75),0,b,3.5,4.68,6);
    feet.push({wing,apron,s});
    for(const x of [s*1.26,s*1.57]) {
      add(fixed,'post',M.brown,x,-.68,z+.57,.17,3.05,.17);
      add(fixed,'post',M.boards,x,.47,z+.57,.19,.18,.19);
    }
  }
  // A small stone island stands apart from the two moving footboards.
  add(fixed,'post',M.stairMoss,0,-.69,2.1,1.77,3.2,1.23);
  add(fixed,'box',M.stairStone,0,h-.18,2.04,r*2,.36,2.58);
  for(let j=-2;j<=2;j++)add(fixed,'box',M.stairMoss,j*.72,h-.23,3.35,.67,.24,.09);
  for(const [radius,depth,m] of [[.86,3.53,M.brown],[.68,3.61,M.accentCoral],[.46,3.69,M.hullCream],[.2,3.79,M.accentYellow]])
    add(fixed,'post',m,0,h-.94,depth,radius,.18,radius,0,Math.PI/2);
  for(const s of [-1,1]) {
    add(fixed,'box',M.brown,s*.98,-.79,b,.43,2.74,2,-s*.36);
    add(fixed,'post',M.stairMoss,s*1.4,-1.83,b,.92,.72,1.63);
  }
  batch(fixed);
  return g=>{
    pivot.rotation.z=Math.atan(g.tilt*h/e);
    rear.scale.x=Math.hypot(1,g.tilt*h/e);
    for(const {wing,apron,s} of feet) {
      const tip=h*(1+s*g.tilt);
      wing.position.y=(h+tip)/2+.012;
      wing.rotation.z=Math.atan((tip-h)*s/(e-r));
      wing.scale.x=1/Math.cos(wing.rotation.z);
      apron.position.y=tip/2;
      apron.rotation.z=-s*Math.atan(tip/3.5);
      apron.scale.x=1/Math.cos(apron.rotation.z);
    }
  };
}
