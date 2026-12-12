import { factions, sides } from './expedition.js?v=0.6.0';
import { fortHealth, sideOf } from './siege.js?v=0.6.0';

export const brawlDuration = 300;
export const fatigueAfter = 60;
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
  return {...at(team,slot ? 15.2 : 14.5,[0,-6.5,6.5][slot]),yaw:Math.atan2(-z,-x)};
}
export function islandCamps() {
  const forts = sides.map(team=>({
    team,brawl:true,...at(team,19.5,-4.6),r:1.96,direction:factions[team].x || -factions[team].z,
    axis:factions[team].x?'z':'x',distance:0,hp:durability,maxHp:durability,hit:0,
  }));
  const bases = sides.map(team=>({
    team,brawl:true,...at(team,24,0),yaw:formation(team,0).yaw,r:2.25,online:true,healing:false,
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
  const own = g.forts[sideOf(u)], slot = u.id%3;
  const visible = v=>!g.blocks(u,v);
  const near = v=>dist(u,v);
  const rivals = g.units.filter(v=>v.hp && v.team!==u.team);
  const rival = nearest(rivals,v=>near(v)+(v.shield?5:0)+(visible(v)?0:6)+v.hp*.018);
  const forts = g.finale ? [] : g.forts.filter(f=>f.hp && f.team!==u.team);
  const focus = u.task==='attack' && g.focus;
  const fort = focus || nearest(forts,f=>near(f)+f.hp*.018+(visible(f)?0:2));
  const direct = target=>({goal:target,target});

  // Once returns cease, chase the remaining drivers even if all four
  // castles are still standing. Guards must leave their posts too.
  if (g.finale || !fort && !rival) return direct(rival);
  if (own.hp && (u.task==='defend' || (u.task==='auto' && slot===2 && fort))) {
    const threat = nearest(rivals.filter(v=>dist(v,own)<15),v=>dist(v,own)+near(v)*.35+(visible(v)?0:4));
    if (threat) return direct(threat);
    const wing = u.task==='defend' && g.units.find(v=>v.team===u.team && v.hp && v.id!==g.active)===u ? -1 : 1;
    const post = {...at(u.team,13.5,wing*4.8),patrol:true};
    return {goal:post,target:rival};
  }
  if (!fort) return direct(rival);
  const canHit = near(fort)<17 && visible(fort);
  if (focus && g.echo && dist(g.echo,fort)<16 && canHit) return direct(fort);
  if (rival && near(rival)<5 && visible(rival)) return direct(rival);
  if (focus || slot===1 || !rival || canHit && near(fort)<near(rival)+4) {
    return {goal:fort,target:canHit ? fort : rival};
  }
  return direct(rival);
}

export function finalPhase(g,elapsed) {
  if (elapsed < brawlDuration) return;
  if (!g.finale) {
    g.finale = true;
    g.solids = g.cover;
    g.order = 'auto';
    g.focus = null;
    for (const u of g.units) { u.task='auto'; u.think=0; }
    g.emit('finale',g.units[g.active]);
  }
  // Keep a stalemate between distant survivors finite, even if the
  // player is parked behind cover. Apply wear simultaneously.
  if (elapsed < brawlDuration+fatigueAfter || !Number.isInteger(elapsed)) return;
  if (!g.fatigue) {
    g.fatigue = true;
    g.emit('fatigue',g.units[g.active]);
  }
  for (const u of g.units) if (u.hp) {
    u.hp = Math.max(0,u.hp-2);
    if (!u.hp) g.emit('out',u);
  }
}

// Resolve all losses at the end of the tick. Waiting for a return counts
// as still competing. Neither a replay nor an empty fort in overtime does.
export function standings(g) {
  for (const base of g.bases) {
    if (base.online || base.out || g.units.some(u=>u.hp && u.team===base.team)) continue;
    base.out = g.ticks;
    g.emit('eliminated',base);
  }
  const left = g.bases.filter(b=>!b.out);
  if (left.length<=1) {
    g.reason = left.length ? 'eliminated' : 'draw';
    g.winner = left[0]?.team || 'draw';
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
