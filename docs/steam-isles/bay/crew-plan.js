import { models, sides } from './expedition.js?v=0.10.0';
import { beaconRadius, beamSpeed, beamWidth, inBeam, landfall, river, surface } from './tides.js?v=0.10.0';

const { abs, atan2, cos, hypot, max, min, sign, sin } = Math;
const inner=river.radius-river.half, outer=river.radius+river.half;
const bearing=u=>atan2(u.z,u.x);

// The four decks are radial. A staging point on their inner bank keeps
// drivers clear of the four diagonal castle berths while they enter.
function approach(u,r,offset=0) {
  const x=abs(u.x)>abs(u.z) ? sign(u.x) : 0;
  const z=x ? 0 : sign(u.z);
  return {x:r*x-offset*z,z:r*z+offset*x,patrol:true};
}

// Rank the crew without running a new A* search per candidate. At high
// tide a car on the far bank must reach a deck before it can cross.
function arrival(g,u) {
  const r=hypot(u.x,u.z), speed=models[u.model].speed*.65;
  let road=max(0,r-beaconRadius), angle=bearing(u);
  if (r>inner) {
    const entry=approach(u,outer);
    const deck=hypot(u.x-entry.x,u.z-entry.z)+outer-beaconRadius;
    const wade=road+min(outer-inner,r-inner)*(1/.6-1);
    const onDeck=min(abs(u.x),abs(u.z))<river.deck-1;
    if (onDeck || g.tide.deep || deck<wade) {
      if (!onDeck) road=deck;
      angle=bearing(entry);
    } else road=wade;
  }
  if (g.beacon.open || g.beacon.preview) {
    const gap=g.beacon.angle+beamSpeed*road/speed-angle;
    road+=3.45*max(0,abs(atan2(sin(gap),cos(gap)))-beamWidth/2);
  }
  // Avoid swapping drivers every time the rotating light passes a teammate.
  return road/speed-(u.duty==='runner' ? 1.5 : 0);
}

export function planCrew(g) {
  const b=g.beacon;
  if (!b?.chase || g.elapsed<landfall) return;
  const old=g.crewPlan;
  if (!old && !b.open && g.order!=='chase') return;
  let live=0;
  for (const u of g.units) if (u.hp) live|=1<<u.id;
  const deep=!!g.tide.deep;
  if (old && g.elapsed<old.next && old.live===live && old.active===g.active &&
      old.order===g.order && old.open===b.open && old.deep===deep) return;
  g.crewPlan={live,active:g.active,order:g.order,open:b.open,deep,next:g.elapsed+.25};
  for (const team of sides) {
    const order=team===g.team && g.active>=0 ? g.order : 'auto';
    const chase=order==='chase';
    let runner, best=Infinity;
    if (chase || b.open && order==='auto') {
      for (const u of g.units) {
        if (u.team!==team || !u.hp || u.id===g.active) continue;
        const eta=arrival(g,u);
        if (eta<best) { best=eta; runner=u; }
      }
    }
    for (const u of g.units) if (u.team===team) {
      const duty=u===runner ? 'runner' : chase && u.hp && u.id!==g.active ? 'support' : null;
      if (duty && duty!==u.duty) u.think=0;
      u.duty=duty;
    }
  }
}

// Guard the threatened approach without parking on the bridge or in the
// capture circle. Normal pathfinding still handles traffic and high water.
function supportPost(g,u) {
  let gate=u, best=Infinity;
  for (const v of g.units) {
    if (!v.hp || v.team===u.team) continue;
    const r=hypot(v.x,v.z);
    if (r<beaconRadius || r>20) continue;
    const risk=r+hypot(v.x-u.x,v.z-u.z)*.55;
    if (risk<best) { best=risk; gate=v; }
  }
  const post=approach(gate,6.65,1.3);
  // Don't brake within the normal patrol tolerance until off the deck.
  if (surface(u.x,u.z)==='bridge') post.waypoint=true;
  return post;
}

export function dutyGoal(g,u) {
  if (!u.duty || !u.hp || u.id===g.active) return null;
  if (u.duty==='support') return supportPost(g,u);
  const b=g.beacon;
  if (hypot(u.x,u.z)>beaconRadius+.4 || !b.open && !b.preview) return approach(u,4.5);
  const driver=g.units[g.active];
  const covering=b.open && g.order==='chase' && driver?.team===u.team &&
    driver.hp && inBeam(driver,b.angle);
  // While the player holds the beam, cover its next turn instead of
  // shoving the player's car off the light. No echo can take this role.
  const angle=covering ? bearing(driver)+1.2 : b.angle+(b.open ? beamSpeed*.7 : 0);
  const r=g.finale ? 4.4 : 3.45;
  return {x:r*cos(angle),z:r*sin(angle),patrol:true};
}
