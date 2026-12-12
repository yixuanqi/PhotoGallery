import { factions, sides } from './expedition.js?v=0.13.0';
import { flankGoal } from './routes.js?v=0.13.0';
import { ferryPassable, onCrossing, ferryLane } from './ferry.js?v=0.13.0';
import { beaconRadius, landfall } from './tides.js?v=0.13.0';
import { canCollect } from './packs.js?v=0.13.0';

const {abs,cos,sin,hypot,sign}=Math;
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const reaches=(g,u,v)=>v?.hp && distance(u,v)<16.7 && !g.blocks(u,v);
const post=({x,z},depth,offset)=>({x:depth*x-offset*z,z:depth*z+offset*x,patrol:true});
const cross=(a,b)=>a.x*b.z-a.z*b.x;
const dot=(a,b)=>a.x*b.x+a.z*b.z;

// Rotate the opening advance each match. Prefer the shore reachable via a
// currently open ferry. The same choice guides the main road and the wing.
function objective(g,own,old) {
  if (g.finale) return null;
  const axis=factions[own.team], bias=g.seed&1 ? 1 : -1;
  let best=Infinity, focus;
  for (const fort of g.forts) {
    if (fort===own || !fort.hp) continue;
    const adjacent=cross(axis,factions[fort.team]);
    let cost=distance(own,fort)+fort.hp/fort.maxHp*9+(fort.ward ? 6 : 0);
    if (old===fort) cost-=6;
    if (!g.converging) {
      if (g.ferry && adjacent) {
        const side=factions[fort.team];
        if (ferryLane(axis.x+side.x,axis.z+side.z).id%2===g.ferry.pair) cost-=24;
      } else if (adjacent===bias) cost-=9;
    } else cost-=g.beacon.scores[fort.team]*1.5;
    if (cost<best) { best=cost; focus=fort; }
  }
  return focus;
}

// Only dispatch one member. A nearby pack across an inlet or behind a hill
// isn't necessarily a short detour. Leave the opening drop for a human.
function supply(g,own,crew,plan) {
  if (!g.packs?.length || g.team===own.team && g.active>=0 && g.elapsed<5) return;
  const driver=g.units[g.active];
  let best=12;
  for (const pack of g.packs) {
    if (driver?.team===own.team && driver.hp && distance(driver,pack)<5) continue;
    for (const u of crew) {
      if (u===plan.recover || u===plan.wing || (u===plan.guard || u===plan.backup) && plan.threat) continue;
      const d=distance(u,pack);
      if (d>13 || !canCollect(g,u,pack) || g.blocks(u,pack)) continue;
      if (g.ferry && !ferryPassable(g.ferry,(pack.x+u.x)/2,(pack.z+u.z)/2,1)) continue;
      let cost=d;
      if (pack.kind==='shield') cost-=plan.threat ? 6 : 2;
      if (pack.kind==='rapid' && u.model==='heavy' || pack.kind==='speed' && d>7) cost-=1;
      if (cost<best) { best=cost; plan.courier=u; plan.pack=pack; }
    }
  }
}

// One shared decision every 0.4 s, not one path search per crew member.
// Deaths, driver handoffs, changes of duty and vanished drops invalidate it.
function strategy(g,team) {
  const i=sides.indexOf(team), own=g.forts[i], base=g.bases[i];
  const squads=g.squads??={};
  const old=squads[team];
  let live=0;
  for (const u of g.units) if (u.team===team && u.hp && u.id!==g.active && !u.duty) live|=1<<u.id;
  if (old && old.next>g.elapsed && old.live===live && old.online===base.online &&
      old.open===g.beacon.open && old.pair===g.ferry?.pair && old.order===g.order &&
      old.focus?.hp!==0 && old.threat?.hp!==0 &&
      (!old.pack || g.packs.includes(old.pack) && canCollect(g,old.courier,old.pack))) return old;
  const plan=squads[team]={next:g.elapsed+.4,live,online:base.online,open:g.beacon.open,
    pair:g.ferry?.pair,order:g.order,focus:objective(g,own,old?.focus),base};
  const crew=g.units.filter(u=>live & (1<<u.id));
  if (g.beacon.open && !g.coordinated && crew.length) {
    // In classic mode one survivor contests the circle. The others screen
    // the approaches even after withdrawal rather than swarming the tower.
    const eta=u=>hypot(u.x,u.z)-(u===old?.runner ? 4 : 0);
    plan.runner=crew.reduce((a,b)=>eta(a)<eta(b)?a:b);
    crew.splice(crew.indexOf(plan.runner),1);
  }
  let risk=Infinity, intruders=0;
  if (own.hp && !g.finale) {
    for (const v of g.units) {
      if (!v.hp || v.team===team) continue;
      const d=distance(own,v);
      if (d>16.5 || g.blocks(own,v)) continue;
      intruders++;
      const cost=d+v.hp*.035+(v.shield ? 7 : 0)-(v===old?.threat ? 2 : 0);
      if (cost<risk) { risk=cost; plan.threat=v; }
    }
  }
  if (base.online && g.elapsed<landfall) {
    let health=Infinity;
    for (const u of crew) {
      const ratio=u.hp/u.maxHp;
      if (ratio>=(u===old?.recover ? .88 : .3) || ratio>=health || distance(u,base)>19) continue;
      plan.recover=u;
      health=ratio;
    }
  }
  if (g.ferry) plan.wing=crew.find(u=>u!==plan.recover && flankGoal(g,u));
  const reserve=crew.filter(u=>u!==plan.recover && u!==plan.wing);
  // A single lookout returns to intercept. A second car only peels off if
  // several enemies are already at the castle, or the keep is badly hurt.
  if (base.online && (plan.threat || crew.length>=3)) {
    const cost=u=>distance(u,plan.threat || own)-(u===old?.guard?3:0)-(u.id%3===2?2:0);
    if (reserve.length) plan.guard=reserve.reduce((a,b)=>cost(a)<cost(b)?a:b);
    if (intruders>1 || plan.threat && own.hp<own.maxHp*.33)
      plan.backup=reserve.find(u=>u!==plan.guard);
  }
  supply(g,own,crew,plan);
  plan.lead=reserve.find(u=>u!==plan.guard && u!==plan.backup && u!==plan.courier);
  if (g.elapsed>=landfall) {
    // Screen left and right without swapping lanes through the runner.
    const axis=factions[team];
    const screen=crew.filter(u=>u!==plan.courier).sort((a,b)=>cross(axis,a)-cross(axis,b));
    plan.left=screen[0];
    if (screen.length===3) plan.rear=screen[1];
  }
  // Publish the handoff together. Drivers normally reconsider at slightly
  // different times, but two cars must never keep chasing the same pack.
  if (old?.courier && old.courier!==plan.courier && old.courier.role==='supply') {
    const prior=old.courier;
    prior.role=prior.duty || prior.task;
    prior.think=0;
  }
  return plan;
}

// Between the two island camps, the inside car takes the short pass.
// Its partner loops around the ridge on the fast trail. Once both are in
// range they hold separate clear spots on opposite edges of the cover.
function advance(g,u,focus,wing) {
  const a=factions[u.team], b=factions[focus.team];
  if (g.converging || !cross(a,b)) return focus;
  if (!g.ferry && dot(u,a)>13 && dot(u,b)<13) {
    const lane=wing ? 20.5 : 13.5;
    return {x:(a.x+b.x)*lane,z:(a.z+b.z)*lane,patrol:true};
  }
  const lateral=dot(focus,a);
  const depth=dot(focus,b);
  const offset=wing ? 2 : 10;
  const reach=wing ? 11 : 6;
  for (const shift of [0,3,-3,6,-6]) {
    const across=lateral+reach+shift;
    const p={x:a.x*across+b.x*(depth-offset),z:a.z*across+b.z*(depth-offset),patrol:true};
    if (distance(p,focus)>15.4 || distance(p,focus)<5 || g.blocks(p,focus) ||
        !ferryPassable(g.ferry,p.x,p.z,1.6) || g.ferry && onCrossing(p.x,p.z)>=0) continue;
    if (g.solids.some(r=>r.hp!==0 && (r.x-p.x)**2+(r.z-p.z)**2<(r.r+1.55)**2)) continue;
    return p;
  }
  return focus;
}

export function squadAssignment(g,u,rival) {
  const p=strategy(g,u.team), a=factions[u.team];
  const threat=reaches(g,u,p.threat) ? p.threat : null;
  const fight=(role,goal,target)=>{ u.role=role; return {goal,target}; };
  if (p.runner===u) {
    const angle=Math.atan2(u.z,u.x)+u.side*.62;
    const goal=hypot(u.x,u.z)<=beaconRadius+.4 ?
      {x:3.6*cos(angle),z:3.6*sin(angle),patrol:true} :
      abs(u.x)>abs(u.z) ? {x:sign(u.x)*4.5,z:0,patrol:true} : {x:0,z:sign(u.z)*4.5,patrol:true};
    return fight('runner',goal,rival);
  }
  // Firing within the repair pad cancels healing.
  if (u===p.recover) return fight('recover',{x:p.base.x,z:p.base.z,patrol:true},null);
  if (u===p.courier) return fight('supply',{x:p.pack.x,z:p.pack.z,patrol:true},threat || rival);
  if (u===p.wing) {
    const goal=flankGoal(g,u);
    if (goal?.waypoint) return fight('flank',goal,rival);
  }
  const protect=u===p.guard || u===p.backup;
  const wing=u!==p.lead;
  const role=protect ? 'guard' : wing ? 'flank' : 'lead';
  const mark=threat || (reaches(g,u,p.focus) && (!rival || distance(u,rival)>5) ? p.focus : rival);
  if (g.elapsed>=landfall) {
    const scorer=g.beacon.scorer;
    const lit=scorer && scorer!==u.team && g.units.find(v=>v.team===scorer &&
      hypot(v.x,v.z)<=beaconRadius && reaches(g,u,v));
    const side=u===p.left ? -1 : 1;
    // If all three are still outside during the preview, keep the third
    // approach behind its two escorts and clear of the bridge mouth.
    const depth=u===p.rear ? 19 : 14.6;
    const station=post(a,depth,side*3.9);
    // One escort watches the exposed neighbouring berth. If everyone
    // fires only at the runners, four camps can replace them indefinitely.
    // Keep prioritising an actual score or a close threat over the berth.
    if (!g.finale && !lit && u===p.left && (!rival || distance(u,rival)>5)) {
      const exposed=g.forts.find(f=>f.team!==u.team && !f.ward && distance(station,f)<13 && reaches(g,u,f));
      if (exposed) return fight('lead',station,exposed);
    }
    return fight(protect ? 'guard' : 'support',station,lit || mark);
  }
  if (protect) {
    const side=sign(cross(a,p.threat || p.focus || a)) || 1;
    const home=g.forts[sides.indexOf(u.team)];
    const depth=g.converging ? Math.max(14.6,dot(home,a)-5) : 20;
    return fight(role,post(a,depth,side*(u===p.backup ? -4 : 5.5)),threat || rival);
  }
  return fight(role,p.focus ? advance(g,u,p.focus,wing) : rival,mark);
}
