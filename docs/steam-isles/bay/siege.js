import { sides, factions, campDepth } from './expedition.js?v=0.13.0';
import { packTypes } from './packs.js?v=0.13.0';
import { convergenceStart, landfall } from './tides.js?v=0.13.0';
import { land } from './traits.js?v=0.13.0';

// Patrols and supplies run on gameplay time in both castle modes.
const teams = ['duck','bear'];
const lane = 5.85, speed = 1.65, home = 15.73;
export const returnDelay = 4, protection = 2, castleDuration = 90;
export const fortHealth = 320;
export const sideOf = u => sides.indexOf(u.team);
const sign = index => index ? 1 : -1;

export function strongholds() {
  const forts = teams.map((team,i) => ({
    team,x:sign(i)*12.17,z:sign(i)*4.6,r:1.96,direction:-sign(i),
    distance:0,maxHp:fortHealth,hp:fortHealth,hit:0,
  }));
  const bases = teams.map((team,i) => ({
    team,x:sign(i)*home,z:0,r:2.25,online:true,healing:false,
  }));
  return {forts,bases};
}

// Centre on each approach, cross the decks at low tide, then turn off
// onto the four diagonal berths. All four bridge exits must stay clear.
function converge(c,elapsed) {
  const oldX=c.x, oldZ=c.z;
  const {x,z} = factions[c.team];
  const age=elapsed-convergenceStart;
  if (age<10) {
    c.startLane ??= c[c.axis];
    c[c.axis]=c.startLane*(1-age/10);
  } else {
    const distance=campDepth-(campDepth-6.65)*Math.min(1,(age-10)/45);
    const angle=Math.PI/4*Math.max(0,Math.min(1,(elapsed-landfall+15)/15));
    c.x=distance*(x*Math.cos(angle)-z*Math.sin(angle));
    c.z=distance*(x*Math.sin(angle)+z*Math.cos(angle));
  }
  c.distance+=Math.hypot(c.x-oldX,c.z-oldZ);
}

export function patrol(g,dt) {
  if (g.finale) return;
  for (const c of g.forts) {
    if (!c.hp) continue;
    c.hit = Math.max(0,c.hit-dt);
    if (g.converging) {
      converge(c,g.elapsed);
      continue;
    }
    const axis = c.axis || 'z', limit = c.brawl ? 7 : lane;
    const old = c[axis];
    c[axis] += c.direction*speed*dt;
    if (Math.abs(c[axis]) > limit) {
      c[axis] = c.direction*(2*limit-Math.abs(c[axis]));
      c.direction *= -1;
    }
    c.distance += c[axis]-old;
  }
}

export function damageFort(g,ball,damage) {
  if (g.finale) return false;
  const fort = g.forts.find(f => f.hp && f.team !== ball.team &&
    Math.hypot(ball.x-f.x,ball.z-f.z)<=f.r+.21);
  if (!fort) return false;
  const lost = Math.min(fort.hp,fort.ward ? Math.ceil(damage*packTypes.shield.factor) : damage);
  fort.hp -= lost;
  fort.hit = .2;
  fort.lastDamage = lost;
  fort.lastEcho = !!ball.echo;
  if (ball.echo) g.units[ball.owner].echoDamage += lost;
  g.units[ball.owner].siege += lost;
  g.emit('impact',fort);
  if (!fort.hp) g.emit('collapse',fort);
  return true;
}

// Find a free berth beside the camp if other drivers are already on it.
// Test the whole oriented vehicle against live traffic, terrain and patrols.
function revive(g,u,base,free) {
  const yaw = base.yaw ?? (sideOf(u) ? Math.PI : 0);
  for (const offset of [0,-2.14,2.14,-4.28,4.28,-6.42,6.42,-8.56,8.56]) {
    const point = base.brawl && base.z ? {x:base.x+offset,z:base.z,yaw} : {x:base.x,z:base.z+offset,yaw};
    if (!free(g,point)) continue;
    Object.assign(u,point,{
      hp:u.maxHp,shield:protection,returns:u.returns+1,respawn:0,
      aim:yaw,speed:0,hit:0,shot:0,dash:0,boost:0,burst:0,
      think:0,wait:.75,course:yaw,gas:0,repair:0,quiet:0,
    });
    if (g.tide) land(u);
    g.emit('revive',u);
    return true;
  }
  return false;
}

// Resolve only after every orb of the tick, including simultaneous losses.
// If the camp goes offline, even a return due this tick must be cancelled.
export function supplies(g,dt,free) {
  for (const [i,b] of g.bases.entries()) {
    b.online = !g.finale && g.forts[i].hp > 0;
    b.healing = false;
  }
  for (const u of g.units) {
    const base = g.bases[sideOf(u)];
    if (!base.online) { u.respawn = 0; continue; }
    if (!u.hp) {
      if (!u.respawn) u.respawn = returnDelay;
      else {
        u.respawn -= dt;
        if (u.respawn < 1e-8 && !revive(g,u,base,free)) u.respawn = dt;
      }
      continue;
    }
    if (u.hit || u.shot) u.quiet = 0;
    else u.quiet += dt;
    if (u.hp >= u.maxHp || u.quiet < 1 || Math.hypot(u.x-base.x,u.z-base.z)>base.r) {
      u.repair = 0;
      continue;
    }
    base.healing = true;
    u.repair += dt;
    if (u.repair >= .25-1e-8) {
      u.hp = Math.min(u.maxHp,u.hp+5);
      u.repair = 0;
      g.emit('repair',u);
    }
  }
}

// A guard stays near its moving castle. Other drivers alternate between
// contesting nearby cars and pressing the opposing castle.
export function objective(g,u,rival,blocks) {
  const own = g.forts[sideOf(u)], other = g.forts[1-sideOf(u)];
  const near = p => Math.hypot(u.x-p.x,u.z-p.z);
  if (!other.hp) return rival;
  if (u.id%3===2 && own.hp) {
    const intruders = g.units.filter(v=>v.hp && v.team!==u.team &&
      Math.hypot(v.x-own.x,v.z-own.z)<12);
    if (intruders.length) return intruders.sort((a,b)=>near(a)-near(b))[0];
    if (near(own)>7 || !rival || near(rival)>11) {
      return {x:own.x*.60,z:own.z*.68,patrol:true};
    }
  }
  if (!rival) return other;
  if (near(rival)<5.2 && !blocks(u,rival)) return rival;
  if (u.id%3===1 || near(other)<near(rival)+3 || near(other)<11) return other;
  return rival;
}
