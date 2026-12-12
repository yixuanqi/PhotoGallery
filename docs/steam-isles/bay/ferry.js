// Four straight inlets meet the tidal ring. In each inlet's local frame
// u points out to sea and v runs along the planks, from bank to bank.
export const ferry={start:11,half:3.2,center:17.7,width:2.9,span:4.3,period:30,warning:5};
export const lanes=[[1,-1],[1,1],[-1,1],[-1,-1]].map(([sx,sz],id)=>
  ({id,sx,sz,angle:Math.atan2(sz,sx)}));
export const ferryLane=(x,z)=>lanes[x>=0 ? (z<0 ? 0 : 1) : (z>=0 ? 2 : 3)];
const {abs,sign,SQRT1_2}=Math;
export const toWorld=({sx,sz},u,v)=>({x:(sx*u-sz*v)*SQRT1_2,z:(sz*u+sx*v)*SQRT1_2});
export const toLocal=({sx,sz},x,z)=>({u:(sx*x+sz*z)*SQRT1_2,v:(sx*z-sz*x)*SQRT1_2});
export const clearance=.91;
const landing=ferry.half+clearance;
const withinDeck=(u,margin)=>abs(u-ferry.center)<=ferry.width-margin+1e-8;

export function ferryState(seed) {
  const first=(seed>>>2)&1;
  return {first,pair:first,seconds:ferry.period,warning:false,held:[]};
}

// A car still clearing an old span keeps only that span, never its opposite
// or a permit to re-enter from the bank. A replay has no physical weight.
export function onCrossing(x,z) {
  const lane=ferryLane(x,z), {u,v}=toLocal(lane,x,z);
  return abs(v)<landing && withinDeck(u,0) ? lane.id : -1;
}

export function releaseDecks(g) {
  const held=g.ferry.held;
  for (let i=held.length-1;i>=0;i--) {
    if (!g.units.some(car=>car.hp && onCrossing(car.x,car.z)===held[i])) held.splice(i,1);
  }
}

export function turnBridges(g) {
  const state=g.ferry, round=Math.floor(g.elapsed/ferry.period);
  const pair=state.first^(round&1);
  state.seconds=Math.ceil((round+1)*ferry.period-g.elapsed);
  const warning=state.seconds<=ferry.warning;
  if (state.pair!==pair || state.warning!==warning) {
    state.warning=warning;
    for (const car of g.units) car.think=0;
    if (pair!==state.pair) {
      state.pair=pair;
      state.held=lanes.filter(lane=>lane.id%2!==pair).map(lane=>lane.id);
      releaseDecks(g);
    }
  }
}

export function exitLane(state,car) {
  if (!state.held.length) return -1;
  const id=onCrossing(car.x,car.z);
  return state.held.includes(id) ? id : -1;
}

export function ferryPassable(state,x,z,margin=0,permit=-1) {
  if (!state) return true;
  const u=(abs(x)+abs(z))*SQRT1_2;
  if (u<=ferry.start-margin || abs(abs(x)-abs(z))*SQRT1_2>=ferry.half+margin) return true;
  const id=ferryLane(x,z).id;
  return (state.pair===id%2 || permit===id) && withinDeck(u,margin);
}

// Slide parallel to the bank, preserving free steering even while accelerating
// into a closed crossing. Project only the blocked component at deck edges.
export function ferryPoint(state,car,point,permit) {
  if (ferryPassable(state,point.x,point.z,clearance,permit)) return point;
  const lane=ferryLane(point.x,point.z);
  const before=toLocal(lane,car.x,car.z), after=toLocal(lane,point.x,point.z);
  if (abs(before.v)>=landing-1e-8) return toWorld(lane,after.u,sign(before.v)*(landing+.00001));
  if (before.u<=ferry.start-clearance+1e-8) return toWorld(lane,ferry.start-clearance-.00001,after.v);
  const edge=ferry.width-clearance-.00001;
  return toWorld(lane,ferry.center+sign(after.u-ferry.center)*edge,after.v);
}

export function ferryHeight(state,x,z) {
  if (!state) return 0;
  const lane=ferryLane(x,z);
  if (lane.id%2!==state.pair && !state.held.includes(lane.id)) return 0;
  const {u,v}=toLocal(lane,x,z);
  return withinDeck(u,0) ? .16*Math.max(0,Math.min(1,(ferry.span-abs(v))/.65)) : 0;
}

export function exitGoal(id,car) {
  const lane=lanes[id], {v}=toLocal(lane,car.x,car.z);
  const side=abs(v)>.25 ? sign(v) : Math.sin(car.yaw-lane.angle)>=0 ? 1 : -1;
  return {...toWorld(lane,ferry.center,side*(landing+1.8)),patrol:true,waypoint:true};
}
