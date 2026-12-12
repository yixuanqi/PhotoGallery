import { river, passable, surface, bankMargin } from './tides.js?v=0.13.0';
import { factions, isles } from './expedition.js?v=0.13.0';
import { terrainAt } from './terrain.js?v=0.13.0';
import { ferry, lanes, onCrossing, ferryPassable, clearance as ferryClearance, toLocal, toWorld } from './ferry.js?v=0.13.0';

function landing(lane,sign,approach=false) {
  // +v runs clockwise. Its right lane lies on the -u side of the deck.
  const v=approach ? 1.2-ferry.span : ferry.span+1.65;
  return {...toWorld(lane,ferry.center-sign*1.2,sign*v),patrol:true,waypoint:true,deck:lane.id,sign};
}

// Send the wing on the open side to the neighbouring shore. Opposite
// flows keep right of one another. The driver can override this with E.
export function flankGoal(g,u) {
  if (!g.ferry || g.converging || g.ferry.warning || u.task!=='auto' || u.id%3===0) return;
  const {x,z}=factions[u.team];
  const lane=lanes.find(l=>l.id%2===g.ferry.pair && l.sx*x+l.sz*z===1);
  const sign=x*lane.sz-z*lane.sx;
  if (u.id%3!==(sign<0 ? 1 : 2)) return;
  const neighbour=g.forts.find(f=>factions[f.team].x===lane.sx-x && factions[f.team].z===lane.sz-z);
  if (!neighbour?.hp) return;
  const pos=toLocal(lane,u.x,u.z);
  if (sign*pos.v>ferry.span+.7) return neighbour;
  // Don't recall a distant wing from the island just as the warning starts.
  const approach=Math.hypot(pos.u-ferry.center,pos.v+sign*ferry.span);
  if (approach>18 || g.ferry.seconds-ferry.warning < approach/4) return;
  // Line up before entering, not after meeting the opposite wing mid-span.
  return landing(lane,sign,sign*pos.v<-ferry.span);
}

// Treat a warning as closed when planning new approaches. The physical
// bridge remains open for players until the actual switch.
const closing={pair:-1};
const access=g=>g.ferry.warning ? closing : g.ferry;
function finishCrossing(g,u,goal) {
  const id=onCrossing(u.x,u.z);
  if (id<0 || id%2!==g.ferry.pair) return;
  const lane=lanes[id];
  if (goal?.deck===id) return landing(lane,goal.sign);
  const heading=u.course ?? u.yaw ?? (goal && Math.atan2(goal.z-u.z,goal.x-u.x));
  const drift=Math.sin(heading-lane.angle);
  const side=Math.abs(drift)>.3 ? drift : toLocal(lane,u.x,u.z).v;
  return landing(lane,Math.sign(side) || 1);
}

// The grid is centred on the lighthouse so each bridge has a centre lane.
// Only the topology is permanent. Each decision checks the current water
// level and castle positions; other drivers use the local steering loop.
const stride=1.5, margin=1.1;
const roadCost=(id,x,z)=>{
  const kind=terrainAt(id,x,z);
  return kind==='mud' ? 1/.68 : kind==='trail' ? 1/1.22 : 1;
};
const half=Math.floor((isles.bounds.x-1.5)/stride), width=2*half+1;
const grid=Array.from({length:width*width},(_,i)=>{
  const x=(i%width-half)*stride, z=(Math.floor(i/width)-half)*stride;
  const shallow=surface(x,z)==='shallows';
  const edges=[];
  for (let j=-1;j<=1;j++) for (let k=-1;k<=1;k++) {
    if (!(j||k) || Math.abs(x/stride+j)>half || Math.abs(z/stride+k)>half) continue;
    edges.push({to:i+j+k*width,dx:j,dz:k*width,length:stride*(j&&k ? Math.SQRT2 : 1)});
  }
  // Sample static surfaces once. Water, bridge closures and moving forts
  // still use the live state during each search.
  return {x,z,edges,isles:shallow ? 1/.6 : roadCost('isles',x,z),
    ferry:shallow ? 1/.6 : roadCost('ferry',x,z)};
});

// Trim the grid path against full segments so a diagonal shortcut cannot
// cut through the flooded ring or the corner of a moving castle.
function clear(g,a,b) {
  const dx=b.x-a.x, dz=b.z-a.z, length2=dx*dx+dz*dz;
  if (!length2) return true;
  for (const rock of g.solids) {
    if (rock.hp===0 || rock===b) continue;
    const x=rock.x-a.x, z=rock.z-a.z;
    const t=Math.min(1,(x*dx+z*dz)/length2);
    if (t<=0) continue; // Always allow moving away from a touching obstacle.
    if ((x-t*dx)**2+(z-t*dz)**2 < (rock.r+margin)**2) return false;
  }
  if (g.tide.deep || g.ferry) {
    // A rising tide can put a driver precisely on the bank. Let the safe
    // clearance grow along the escape path instead of stranding it there.
    const steps=Math.ceil(Math.sqrt(length2)/.32);
    const initial=passable(a.x,a.z,g.tide.deep,margin) ? margin : bankMargin(g.tide.deep);
    const gates=g.ferry && access(g);
    // Leave more than half a sample of clearance around the squared-off
    // inlet corners, with an escape allowance for cars touching a bank.
    const bank=gates && !ferryPassable(gates,a.x,a.z,margin) ? ferryClearance : margin;
    for (let i=1;i<=steps;i++) {
      const clearance=Math.min(margin,Math.max(initial,.18*i));
      const x=a.x+dx*i/steps,z=a.z+dz*i/steps;
      if (!passable(x,z,g.tide.deep,clearance) ||
          (gates && !ferryPassable(gates,x,z,Math.min(margin,Math.max(bank,.18*i))))) return false;
    }
  }
  return true;
}

// Scratch storage is reused between synchronous A* searches. An unobstructed
// goal keeps its own identity, including its attack or guard behaviour.
const free=new Int8Array(grid.length), prev=new Int16Array(grid.length);
const cost=new Float64Array(grid.length), rank=new Float64Array(grid.length);
const open=[];
function walkable(g,i) {
  if (free[i]) return free[i]>0;
  const {x,z}=grid[i];
  free[i]=-1;
  if (!passable(x,z,g.tide.deep,margin)) return false;
  if (g.ferry && !ferryPassable(access(g),x,z,margin)) return false;
  for (const rock of g.solids) {
    if (rock.hp!==0 && (rock.x-x)**2+(rock.z-z)**2 < (rock.r+margin)**2) return false;
  }
  free[i]=1;
  return true;
}

export function route(g,u,goal) {
  if (g.ferry) {
    const exit=finishCrossing(g,u,goal);
    if (exit) return exit;
  }
  if (!goal || !g.tide || clear(g,u,goal)) return goal;
  // After landfall the gap between tower and castle is just wide enough
  // for one car. Follow a short chord through it instead of steering back
  // outside the capture circle to find a wider path on the coarse grid.
  const inner=river.radius-river.half;
  if (Math.hypot(u.x,u.z)<inner && Math.hypot(goal.x,goal.z)<inner) {
    const turn=Math.atan2(u.x*goal.z-u.z*goal.x,u.x*goal.x+u.z*goal.z);
    const bearing=Math.atan2(u.z,u.x)+Math.max(-.6,Math.min(.6,turn));
    const p={x:3.45*Math.cos(bearing),z:3.45*Math.sin(bearing)};
    if (Math.hypot(p.x-u.x,p.z-u.z)>.3 && clear(g,u,p)) return {...p,patrol:true,waypoint:true};
  }
  const map=g.ferry ? 'ferry' : 'isles';
  const start=Math.round(u.x/stride)+half+(Math.round(u.z/stride)+half)*width;
  const distance=i=>Math.hypot(grid[i].x-goal.x,grid[i].z-goal.z);
  free.fill(0);
  cost.fill(Infinity);
  open.length=0;
  open.push(start);
  cost[start]=0;
  rank[start]=distance(start);
  // Inputs change several times per second. If a target is wedged between
  // a castle and the bank, advance towards the best reachable cell now.
  let best=start;
  for (let n=0;open.length && n<384;n++) {
    let k=0;
    for (let j=1;j<open.length;j++) if (rank[open[j]]<rank[open[k]]) k=j;
    const i=open[k];
    open[k]=open[open.length-1];
    open.pop();
    if (distance(i)<distance(best)) best=i;
    const gap=distance(i)-(goal.r||0);
    if (gap<1.8 || (gap<2*stride && clear(g,grid[i],goal))) { best=i; break; }
    for (const {to,dx,dz,length} of grid[i].edges) {
      const score=cost[i]+length*grid[to][map];
      if (score>=cost[to] || !walkable(g,to)) continue;
      if (i!==start && dx && dz && (!walkable(g,i+dx) || !walkable(g,i+dz))) continue;
      if (i===start && !clear(g,u,grid[to])) continue;
      if (!Number.isFinite(cost[to])) open.push(to);
      cost[to]=score;
      rank[to]=score+distance(to);
      prev[to]=i;
    }
  }
  for (let i=best;i!==start;i=prev[i]) {
    const p=grid[i];
    if (clear(g,u,p)) return {x:p.x,z:p.z,patrol:true,waypoint:true};
  }
  return goal;
}
