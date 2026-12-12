// Each bank is reflected about its camp axis and repeated at quarter turns.
// Distances are in world units. The grass mesh samples these same functions.
const {abs,min,max,sqrt}=Math;
export const trailRadius=1.58, ringRadius=30.25;
export const paths={
  isles:[[15.6,4.25],[20.5,6.5],[26.95,12.24]],
  ferry:[[15.5,9.5],[20.5,6.5],[25.8,11.8],[29.8,12.35]],
};

// Squared distance to a rounded stretch of road.
function line(x,z,[a,b],[c,d]) {
  const dx=c-a, dz=d-b;
  const t=max(0,min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
  return (x-a-t*dx)**2+(z-b-t*dz)**2;
}

export function trailDistance(mapId,x,z) {
  const a=max(abs(x),abs(z)), b=min(abs(x),abs(z));
  const path=paths[mapId];
  let distance=Infinity;
  for (let i=1;i<path.length;i++) distance=min(distance,line(a,b,path[i-1],path[i]));
  if (mapId==='isles') return min(sqrt(distance),abs(sqrt(x*x+z*z)-ringRadius));
  // The planks and the strip of water below them have their own movement rules.
  return max(sqrt(distance),trailRadius+5.95-(a-b));
}

// The long puddle follows the diagonal x+z, x-z. The smaller patch faces
// the camp axis. Keep their centres and sizes shared with the brushwork.
export const mudPatches={
  isles:{long:[29,0,5.6,2.9],small:[19.1,10.6,2.1,1.5],scale:1.8},
  ferry:{long:[41,9.8,5.1,2.65],small:[22.6,3.25,2.15,1.36],scale:1.6},
};
const ellipse=(x,z,[a,b,w,h])=>((x-a)/w)**2+((z-b)/h)**2;
export function mudDistance(mapId,x,z) {
  const a=max(abs(x),abs(z)), b=min(abs(x),abs(z));
  const {long,small,scale}=mudPatches[mapId];
  return (sqrt(min(ellipse(a+b,a-b,long),ellipse(a,b,small)))-1)*scale;
}

export function terrainAt(mapId,x,z) {
  if (mapId!=='isles' && mapId!=='ferry') return 'grass';
  if (trailDistance(mapId,x,z)<trailRadius) return 'trail';
  return mudDistance(mapId,x,z)<0 ? 'mud' : 'grass';
}
