import { factions, sides, campDepth } from './expedition.js?v=0.13.0';
import { fortHealth, sideOf } from './siege.js?v=0.13.0';
import { tideAt, claim, pointBeam, convergenceStart, beaconOpens, landfall, beaconRadius, withdrawal } from './tides.js?v=0.13.0';
import { dutyGoal } from './crew-plan.js?v=0.13.0';
import { turnBridges } from './ferry.js?v=0.13.0';
import { squadAssignment } from './squad.js?v=0.13.0';

export const brawlDuration = withdrawal;
// Three opposing squads can pressure one castle simultaneously.
const durability = 3*fortHealth;
const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const nearest = (list,score) => {
  let best, cost = Infinity;
  for (const item of list) {
    const value = score(item);
    if (value < cost) { best = item; cost = value; }
  }
  return best;
};

// Rotate one formation around the lighthouse. The fixed repair pads sit
// behind the patrol lane, never within the sweep of a passing castle.
function at(team,depth,lateral) {
  const {x,z} = factions[team];
  return {x:x*depth-z*lateral,z:z*depth+x*lateral};
}
export function formation(team,slot) {
  const {x,z} = factions[team];
  return {...at(team,slot ? 20.5 : 20,[0,-6.5,6.5][slot]),yaw:Math.atan2(-z,-x)};
}
export function islandCamps() {
  const forts = sides.map(team=>({
    team,brawl:true,...at(team,campDepth,-4.6),r:1.96,direction:factions[team].x || -factions[team].z,
    axis:factions[team].x?'z':'x',distance:0,hp:durability,maxHp:durability,hit:0,
  }));
  const bases = sides.map(team=>({
    team,brawl:true,...at(team,31,0),yaw:formation(team,0).yaw,r:2.25,online:true,healing:false,
  }));
  return {forts,bases};
}

// E marks a single objective for both wingmen. A replay close to that
// castle gives it priority. No global 'opponent' is assumed by the bots.
export function rallyPoint(g) {
  if (g.order!=='attack' || g.finale) return null;
  const captain = g.units[g.active];
  const pivot = g.echo || (captain.hp ? captain : g.bases[sideOf(captain)]);
  return nearest(g.forts.filter(f=>f.hp && f.team!==g.team),f=>dist(f,pivot));
}

export function assignment(g,u) {
  const own = g.forts[sideOf(u)];
  const visible = v=>!g.blocks(u,v);
  const near = v=>dist(u,v);
  const rivals = g.units.filter(v=>v.hp && v.team!==u.team);
  // At every spawn two neighbours are equidistant. Break near-ties in
  // favour of the incoming wing, not the first team in the roster.
  const rival = nearest(rivals,v=>near(v)+(v.shield?5:0)+(v.guard?3:0)+
    (visible(v)?0:6)+v.hp*.018-(v.id%3===1 ? .25 : 0));
  const direct=target=>({goal:target,target});
  if (u.id===g.active) return direct(rival);
  // A player order takes priority over the autonomous squad's shared goals.
  // The runner/support planner still owns the moving beam.
  u.role=u.duty || u.task;
  if (u.duty) {
    const goal=dutyGoal(g,u);
    const inside=nearest(rivals.filter(v=>Math.hypot(v.x,v.z)<=beaconRadius && visible(v)),near);
    if (goal) return {goal,target:inside || rival};
  }
  if (u.task==='auto') return squadAssignment(g,u,rival);
  if (u.task==='defend' && own.hp) {
    const threat = nearest(rivals.filter(v=>dist(v,own)<15),v=>dist(v,own)+near(v)*.35+(visible(v)?0:4));
    const wing=g.units.find(v=>v.team===u.team && v.hp && v.id!==g.active)===u ? -1 : 1;
    const goal=g.converging ?
      {x:own.x-wing*own.z*3.7/Math.hypot(own.x,own.z),z:own.z+wing*own.x*3.7/Math.hypot(own.x,own.z),patrol:true} :
      {...at(u.team,20,wing*5.5),patrol:true};
    return {goal,target:threat && visible(threat) ? threat : rival};
  }
  const fort=g.focus || nearest(g.forts.filter(f=>f.hp && f.team!==u.team),near);
  if (!fort && g.beacon.open) return squadAssignment(g,u,rival);
  if (!fort) return direct(rival);
  const canHit = near(fort)<17 && visible(fort);
  if (g.echo && dist(g.echo,fort)<16 && canHit) return direct(fort);
  if (rival && near(rival)<5 && visible(rival)) return direct(rival);
  return {goal:fort,target:canHit ? fort : rival};
}

export function battlefield(g,elapsed) {
  g.elapsed=elapsed;
  if (g.ferry) turnBridges(g);
  pointBeam(g.beacon,elapsed);
  const before=g.tide;
  g.tide=tideAt(elapsed);
  if (before.phase!=='rising' && g.tide.phase==='rising') g.emit('rising');
  if (before.deep && !g.tide.deep && elapsed!==beaconOpens) g.emit('low');
  if (!g.converging && elapsed>=convergenceStart) {
    g.converging=true;
    g.emit('converge');
  }
  if (elapsed===landfall) g.emit('landfall');
  if (!g.beacon.open && elapsed>=beaconOpens) {
    g.beacon.open=true;
    for (const u of g.units) u.think=0;
    g.emit('beacon');
  }
  if (elapsed < brawlDuration) return;
  if (!g.finale) {
    g.finale = true;
    g.solids = g.cover;
    if (g.order!=='chase') g.order = 'auto';
    g.focus = null;
    for (const u of g.units) {
      u.task=u.hp && u.team===g.team && u.id!==g.active ? g.order : 'auto';
      u.think=0;
    }
    g.emit('finale',g.units[g.active]);
  }
}

// Resolve all losses at the end of the tick. Waiting for a return counts
// as still competing. Neither a replay nor an empty fort in overtime does.
export function standings(g,dt) {
  for (const base of g.bases) {
    if (base.online || base.out || g.units.some(u=>u.hp && u.team===base.team)) continue;
    base.out = g.ticks;
    g.emit('eliminated',base);
  }
  const left = g.bases.filter(b=>!b.out);
  if (left.length<=1) {
    g.reason = left.length ? 'eliminated' : 'draw';
    g.winner = left[0]?.team || 'draw';
  } else claim(g,dt,g.elapsed);
  if (g.winner) {
    g.emit('end',g.units[g.active]);
  } else if (g.bases[sides.indexOf(g.team)].out) {
    // Spectating changes only the camera. Never give the player's inputs
    // or previous echo to a surviving rival.
    g.spectating = true;
    g.order = 'auto';
    g.focus = null;
    if (!g.units[g.follow]?.hp) g.follow = g.units.find(u=>u.hp)?.id;
  }
}

export function nextView(g) {
  const live = g.units.filter(u=>u.hp);
  if (!live.length) return;
  const next = (live.findIndex(u=>u.id===g.follow)+1)%live.length;
  g.follow = live[next].id;
}
