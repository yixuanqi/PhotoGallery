import { castleDuration, strongholds, patrol, supplies, damageFort, objective } from './siege.js?v=0.13.0';
import { record, replay, command, reconcile, directive } from './tactics.js?v=0.13.0';
import { islandCamps, formation, brawlDuration, assignment as islandGoal, standings, battlefield, rallyPoint } from './brawl.js?v=0.13.0';
import { tideAt, newBeacon, bankPoint, bankMargin, passable, surface, beaconOpens, previewTime } from './tides.js?v=0.13.0';
import { route } from './routes.js?v=0.13.0';
import { fields, models, sides } from './expedition.js?v=0.13.0';
import { startSurvival, survivalStep } from './survival.js?v=0.13.0';
import { burst, glide, land, tickTrait, orbitDistance, tryBurst } from './traits.js?v=0.13.0';
import { planCrew } from './crew-plan.js?v=0.13.0';
import { initPacks, stepPacks, packTypes } from './packs.js?v=0.13.0';
import { terrainAt } from './terrain.js?v=0.13.0';
import { clearance, ferryState, ferryPassable, ferryPoint, exitLane, exitGoal, releaseDecks } from './ferry.js?v=0.13.0';

// All gameplay runs on fixed ticks. Neither the view nor the cursor feeds back
// into movement. +X is screen right and +Z points down the screen.
export const step = 1 / 60;
export const ready = 2, duration = 75, dashDelay = models.standard.dash, driveSpeed = models.standard.speed;
export const cover = fields.bay.cover;
const small = {x:18,z:11};
const ends = [-.51, .51], radius = .98, orbSpeed = 14;
export const damage = models.standard.power, castleReach = 16;
const { sin, cos, atan2, hypot, abs, PI } = Math;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const angle = a => atan2(sin(a), cos(a));
const towards = (n, goal, d) => n + clamp(goal - n, -d, d);

export function match(team = 'duck', seed = 1, mode = 'relay', mapId = 'bay', model = 'standard', rule='chase', practice=false) {
  const castle = mode === 'castle', brawl = mode === 'brawl';
  if (brawl && mapId!=='ferry') mapId='isles';
  if (!brawl && (mapId==='isles' || mapId==='ferry')) mapId='bay';
  const {cover:terrain,bounds=small} = fields[mapId];
  const {forts,bases} = brawl ? islandCamps() : castle ? strongholds() : {forts:[],bases:[]};
  const units = Array.from({ length: brawl ? 12 : 6 }, (_, id) => {
    const duck = id < 3, slot = id % 3, side = sides[Math.floor(id/3)];
    const startX = castle ? (slot ? 8.45 : 8.8) : (slot ? 13 : 11);
    const {x,z,yaw} = brawl ? formation(side,slot,mapId==='ferry') : {
      x:(duck ? -1 : 1)*startX,z:(castle ? [0,-7.45,7.45] : [0,-6.7,6.7])[slot],yaw:duck ? 0 : PI,
    };
    // Mirror the lead vehicles. A handoff keeps the teammate's own model.
    const type = slot===0 ? model : 'standard';
    const hp = models[type].hp;
    return {
      id,team:side,x,z,yaw,aim: yaw, hp, maxHp:hp,
      model:type, present:true, points:0, hits:0,
      respawn:0, returns:0, shield:0, siege:0, quiet:0, repair:0,
      task:'auto', casts:0, echoDamage:0,
      speed: 0, distance: 0, hit: 0, shot: 0, dash: 0, boost: 0, burst: 0,
      wait: 0, think: 0, course: yaw, gas: 0, side: slot === 1 ? -1 : 1,
    };
  });
  const g = {
    mode, mapId, model, seed:seed>>>0, bounds, forts, bases, cover:terrain, solids:[...terrain,...forts],
    blocks:(a,b)=>blocks(terrain,a,b), duration:brawl ? brawlDuration : castle ? castleDuration : mode==='relay' ? duration : null,
    reason:null, team, active: sides.indexOf(team)*3, units, orbs: [], shots: 0, dashes: 0,
    order:'auto', echo:null, echoCooldown:0, tape:[], replay:[],
    botTapes:brawl ? units.filter(u=>u.id%3===0 && u.team!==team)
      .map(u=>({id:u.id,tape:[],replay:[],echo:null,echoCooldown:0})) : [],
    ticks: 0, time: 0, rolling: 0, winner: null, emit() {},
    random: () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296),
  };
  if (mode==='survival') startSurvival(g);
  if (brawl) {
    if (mapId==='ferry') g.ferry=ferryState(seed);
    // Read the opening bearing before bot choices advance the random seed.
    Object.assign(g,{tide:tideAt(0),beacon:newBeacon(sides,seed,rule!=='classic'),
      coordinated:rule==='chase',elapsed:0,converging:false,offset:practice ? beaconOpens-previewTime : 0});
    for (const u of units) {
      land(u);
      u.duty=null;
      // Vary the initial circling direction. A fixed side used to lead
      // the same pairs into each other before either saw the lighthouse.
      u.side=g.random()<.5 ? -1 : 1;
    }
    // A practice link starts with fresh rosters, camps and empty replays.
    // Only the island clock advances, never the driver's cooldown clock.
    if (g.offset) {
      battlefield(g,g.offset);
      patrol(g,0);
    }
    initPacks(g);
  }
  return g;
}

export function teamStats(g, team) {
  const live = g.units.filter(u => u.team === team && u.hp > 0);
  return { alive: live.length, hp: live.reduce((n, u) => n + u.hp, 0) };
}

// Use the actual oriented footprint, including when turning against a bank.
// A small normal displacement frees the pivot without straightening the hull.
function fit(x, z, yaw, adjust, solids, bounds) {
  const limitX = bounds.x-radius, limitZ = bounds.z-radius;
  const dx = cos(yaw), dz = sin(yaw);
  let corrected = false;
  for (const end of ends) {
    const a = x + end * dx, b = z + end * dz;
    if (abs(a) > limitX || abs(b) > limitZ) {
      if (!adjust) return false;
      x += clamp(a, -limitX+.0001, limitX-.0001) - a;
      z += clamp(b, -limitZ+.0001, limitZ-.0001) - b;
      corrected = true;
    }
    for (const rock of solids) {
      if (rock.hp === 0) continue;
      const vx = a - rock.x, vz = b - rock.z, r = rock.r + radius;
      if (vx * vx + vz * vz >= r * r) continue;
      if (!adjust) return false;
      const push = (r + .0001) / (hypot(vx, vz) || 1) - 1;
      x += vx * push;
      z += vz * push;
      corrected = true;
    }
  }
  if (!adjust) return true;
  if (corrected && !clearHull(x, z, yaw, solids, bounds)) return null;
  return { x, z };
}

export function clearHull(x, z, yaw, solids = cover, bounds = small) {
  return fit(x, z, yaw, false, solids, bounds);
}

function move(g, u, dx, dz, yaw = u.yaw) {
  const deep = g.tide?.deep;
  const margin = deep ? bankMargin(deep) : 0;
  let point = deep ? bankPoint(u,u.x+dx,u.z+dz,deep) : {x:u.x+dx,z:u.z+dz};
  const permit=g.ferry ? exitLane(g.ferry,u) : -1;
  if (g.ferry) point=ferryPoint(g.ferry,u,point,permit);
  let p = fit(point.x,point.z,yaw,true,g.solids,g.bounds);
  if (!p || (deep && !passable(p.x,p.z,deep,margin)) ||
      (g.ferry && !ferryPassable(g.ferry,p.x,p.z,clearance,permit))) {
    // Do not let a castle push a car through the water or squeeze it
    // into the tower. Search only if the stationary pose became invalid.
    if (!g.tide || (passable(u.x,u.z,deep,margin) && clearHull(u.x,u.z,u.yaw,g.solids,g.bounds))) return;
    p = null;
    for (let r=.1;r<=4 && !p;r+=.16) for (let j=0;j<24;j++) {
      const x=u.x+r*cos(j*PI/12), z=u.z+r*sin(j*PI/12);
      if (passable(x,z,deep,margin) && ferryPassable(g.ferry,x,z,clearance,permit) && clearHull(x,z,yaw,g.solids,g.bounds)) {
        p={x,z};
        break;
      }
    }
    if (!p) return;
  }
  u.x = p.x;
  u.z = p.z;
  u.yaw = yaw;
}

function freeSpawn(g,p) {
  if (g.ferry && !ferryPassable(g.ferry,p.x,p.z,1)) return false;
  if (!clearHull(p.x,p.z,p.yaw,g.solids,g.bounds)) return false;
  for (const v of g.units) if (v.hp) {
    for (const a of ends) for (const b of ends) {
      if (hypot(p.x+a*cos(p.yaw)-v.x-b*cos(v.yaw),
        p.z+a*sin(p.yaw)-v.z-b*sin(v.yaw)) < 2*radius) return false;
    }
  }
  return true;
}

// Resolve only the remaining penetration against the free side. A wall,
// bridge lip or passing castle can reject part of the first correction.
// Yield laterally in a head-on jam, without changing either vehicle's yaw.
function splitContact(g,a,b,nx,nz,depth) {
  const first=a.id===g.active ? .22 : b.id===g.active ? .78 : .5;
  const ax=a.x,az=a.z,bx=b.x,bz=b.z;
  move(g,a,nx*depth*first,nz*depth*first);
  const rest=depth-((a.x-ax)*nx+(a.z-az)*nz);
  if (rest>.00001) move(g,b,-nx*rest,-nz*rest);
  const left=rest+(b.x-bx)*nx+(b.z-bz)*nz;
  if (left>.00001) move(g,a,nx*left,nz*left);
}

function yieldToDriver(g,a,b) {
  const p=a.id===g.active?a:b.id===g.active?b:null;
  if (!p || Math.abs(p.speed)<1.5) return;
  const other=p===a?b:a;
  const dx=cos(p.yaw)*Math.sign(p.speed),dz=sin(p.yaw)*Math.sign(p.speed);
  const x=other.x-p.x,z=other.z-p.z;
  if (dx*x+dz*z<=0) return;
  const cross=dx*z-dz*x;
  // Move the AI a little towards the nearer passing lane. If its side
  // is blocked, try the opposite side before the next steering decision.
  const shift=(cross<0?-1:1)*step*Math.min(3.8,abs(p.speed));
  move(g,other,-dz*shift,dx*shift);
  if (abs(cross)<.35 && abs(other.x-p.x-x)+abs(other.z-p.z-z)<.005)
    move(g,other,dz*shift,-dx*shift);
}

function separate(g, a, b) {
  if (abs(a.x - b.x) > 3 || abs(a.z - b.z) > 3) return;
  let touching=false;
  for (const l of ends) for (const r of ends) {
    const x = a.x + l * cos(a.yaw) - b.x - r * cos(b.yaw);
    const z = a.z + l * sin(a.yaw) - b.z - r * sin(b.yaw);
    const d = hypot(x, z);
    if (d >= radius * 2) continue;
    if (g.tide) {
      splitContact(g,a,b,d?x/d:-sin(a.yaw),d?z/d:cos(a.yaw),radius*2-d);
      touching=true;
      continue;
    }
    const k = (radius * 2 - d) / (d || 1) / 2;
    move(g, a, x * k, z * k);
    move(g, b, -x * k, -z * k);
  }
  if (touching) yieldToDriver(g,a,b);
}

function blocks(terrain,a,b) {
  const x = b.x - a.x, z = b.z - a.z;
  return terrain.some(r => {
    const t = clamp(((r.x-a.x)*x + (r.z-a.z)*z) / (x*x + z*z || 1), 0, 1);
    return (a.x + x*t - r.x)**2 + (a.z + z*t - r.z)**2 < (r.r + .21)**2;
  });
}

function assignment(g, u) {
  if (g.mode==='brawl') return islandGoal(g,u);
  const {blocks} = g;
  if (u.task !== 'auto') return directive(g,u,blocks);
  let goal, best = Infinity;
  for (const v of g.units) {
    if (!v.hp || v.team === u.team) continue;
    const cost = hypot(v.x - u.x, v.z - u.z) + (blocks(u, v) ? 5 : 0) +
      (v.id % 3 === u.id % 3 ? -2 : 0);
    if (cost < best) { best = cost; goal = v; }
  }
  if (g.forts.length) goal = objective(g,u,goal,blocks);
  return {goal,target:goal?.patrol ? null : goal};
}

// Bots pick a short walkable arc. Blend in lane preferences, circling and
// separation so the other drivers do not all queue on the same path.
function think(g, u) {
  u.think = .17 + g.random() * .11;
  const {goal:destination,target} = assignment(g,u);
  const permit=g.ferry ? exitLane(g.ferry,u) : -1;
  const goal = permit>=0 ? exitGoal(permit,u) : g.tide ? route(g,u,destination) : destination;
  if (!goal) { u.gas = 0; return; }
  const x = goal.x - u.x, z = goal.z - u.z, dist = hypot(x, z);
  if (goal.patrol && !goal.waypoint && dist < (g.beacon?.open ? .55 : 1.2)) {
    u.gas = 0;
    botShot(g,u,target);
    return;
  }
  const bearing = atan2(z, x), blocked = g.blocks(u, goal);
  if (g.random() < .035) u.side *= -1;
  const spacing = g.tide ? orbitDistance(u) : 12;
  const orbit = goal.patrol ? 0 : blocked ? .5 : clamp((spacing - dist) * .26, 0, 2.26);
  const heading = bearing + u.side * orbit;
  const hazards = g.orbs.filter(b => b.team !== u.team && hypot(b.x-u.x, b.z-u.z) < 11);
  // Remember a stream of balls even when there is a short gap between them.
  // This prevents both teams constantly driving back into the centre lane.
  const stream = goal.shot > 0 && !blocked;
  const cross = (a,b) => Math.abs((b-goal.z)*cos(goal.aim) - (a-goal.x)*sin(goal.aim));
  const traffic=g.tide && g.units.filter(v=>v!==u && v.hp && abs(v.x-u.x)<10 && abs(v.z-u.z)<10)
    .map(v=>({x:v.x,z:v.z,vx:v.speed*cos(v.yaw),vz:v.speed*sin(v.yaw),driver:v.id===g.active}));
  let high = -Infinity;
  for (let i = 0; i < 16; i++) {
    const dir = i * PI / 8, dx = cos(dir), dz = sin(dir);
    let score = (goal.waypoint || g.beacon?.open ? 5 : 2.6)*cos(heading - dir) + .67*cos(dir - u.course) + .4*cos(dir - u.yaw);
    for (const t of [1, 2.2, 3.5]) {
      const a = u.x + dx*t, b = u.z + dz*t;
      if ((g.tide?.deep && !passable(a,b,g.tide.deep,1)) ||
          (g.ferry && !ferryPassable(g.ferry,a,b,1,permit)) ||
          !clearHull(a, b, dir, g.solids,g.bounds)) { score -= 6 / t; break; }
      if (stream && cross(a,b) < 1.95) score -= 1.6;
      for (const orb of hazards) {
        const dt = t / 4.8;
        if (hypot(orb.x + orb.dx*orbSpeed*dt - a, orb.z + orb.dz*orbSpeed*dt - b) < 2) score -= 3.7;
      }
      if (traffic) for (const v of traffic) {
        const dt=t/6,rx=v.x-a+v.vx*dt,rz=v.z-b+v.vz*dt;
        const gap=rx*rx+rz*rz;
        if (gap>20) continue;
        // Compare future positions. When oncoming cars converge, each
        // prefers its right side of the road instead of mirroring the other.
        score-=Math.max(0,(v.driver?4.2:3.55)-Math.sqrt(gap))*(v.driver?1.65:1.08);
        if (dx*v.vx+dz*v.vz<-1 && dx*rz-dz*rx>0) score-=.62;
      }
      else for (const other of g.units) {
        if (other === u || !other.hp) continue;
        score -= Math.max(0, 3.1 - hypot(other.x - a, other.z - b)) * .55;
      }
    }
    if (score > high) { high = score; u.course = dir; }
  }
  u.gas = dist > 10 ? .84 : .65;
  if (g.tide) tryBurst(g,u,goal,dist,hazards,models[u.model].dash);
  botShot(g,u,target);
}

function botShot(g,u,target) {
  if (target && !u.wait && !g.blocks(u,target) && hypot(target.x-u.x,target.z-u.z) < 17) {
    const pace = g.wave ? Math.max(.65,1.24-.06*g.wave) : 1;
    u.aim = atan2(target.z-u.z,target.x-u.x) + (g.random() - .5) * .54 * pace;
    u.wait = (1.14 + g.random() * 1.04) * pace * shotDelay(u) / models.standard.delay;
    toss(g, u);
  }
}

const shotDelay=u=>models[u.model].delay/(u.buff?.kind==='rapid'?packTypes.rapid.factor:1);
function toss(g, u, echo = false) {
  const dx = cos(u.aim), dz = sin(u.aim);
  // Trace from the centre too, so a flower bed touching the nose still blocks.
  const ball = { x: u.x + dx*1.65, z: u.z + dz*1.65, dx, dz, owner: u.id, team: u.team };
  if (g.mode !== 'relay') ball.travel = 1.65;
  if (echo) {
    ball.echo = true;
    if (u.enhanced) ball.enhanced = true;
  }
  else {
    u.shot = shotDelay(u);
    if (u.buff?.kind==='power') ball.powered=true;
    u.shield = 0;
    if (u.id === g.active) g.shots++;
  }
  if (g.blocks(u, ball)) g.emit('pop', ball);
  else { g.orbs.push(ball); g.emit('shoot', ball); }
}

function drive(g, u, keys) {
  const spec = models[u.model];
  for (const key of ['hit','shot','boost','dash','think','wait','shield'])
    u[key] = Math.max(0, u[key] - step - 1e-10);
  if (g.tide) {
    tickTrait(u,step);
    u.wading=surface(u.x,u.z)==='shallows';
  }
  let gas, turn;
  if (u.id === g.active) {
    gas = keys.throttle || 0;
    turn = keys.turn || 0;
    if (keys.dash && !u.dash) burst(g,u,gas,spec.dash);
    const keyboard = keys.fireX || keys.fireZ || keys.forward;
    if (keyboard) {
      u.aim = keys.fireX || keys.fireZ ? atan2(keys.fireZ || 0, keys.fireX || 0) : u.yaw;
    } else if (Number.isFinite(keys.mouseAim)) {
      u.aim = keys.mouseAim;
    }
    const fired = !g.intermission && !u.shot && !!(keyboard || keys.mouseFire);
    if (fired) toss(g, u);
    if (g.mode !== 'relay' && !g.intermission) record(g,u,fired,step);
  } else {
    if (!u.think) think(g, u);
    if (g.botTapes.length && u.id%3===0) {
      const state = g.botTapes.find(t=>t.id===u.id);
      if (state) record(state,u,u.shot===shotDelay(u),step);
    }
    const delta = angle(u.course - u.yaw);
    turn = clamp(delta / (spec.turn * step * (u.drift ? 1.5 : 1)), -1, 1);
    gas = u.gas * clamp(1.6 - abs(delta), .05, 1);
  }
  const yaw = u.yaw + turn * step * spec.turn * (u.drift ? 1.5 : 1);
  u.speed = towards(u.speed, gas * (gas < 0 ? spec.speed*.75 : spec.speed), (gas ? 22 : 28)*step);
  const travel = u.drift ? glide(u,yaw,step) : yaw;
  const ground=g.tide && !u.wading ? terrainAt(g.mapId,u.x,u.z) : 'grass';
  if (g.tide) u.ground=ground;
  const road=u.wading && !u.drift ? .6 : ground==='trail' ? 1.22 : ground==='mud' ? .68 : 1;
  const distance = (u.boost ? u.burst : u.speed*(u.buff?.kind==='speed'?packTypes.speed.factor:1)) * step * road;
  const ox = u.x, oz = u.z;
  move(g, u, cos(travel)*distance, sin(travel)*distance, yaw);
  u.distance += (u.x - ox)*cos(yaw) + (u.z - oz)*sin(yaw);
}

function advance(g, ball) {
  if (g.mode !== 'relay') {
    ball.travel = (ball.travel || 0) + orbSpeed * step;
    if (ball.travel > castleReach) {
      g.emit('pop',ball);
      return false;
    }
  }
  ball.x += ball.dx * orbSpeed * step;
  ball.z += ball.dz * orbSpeed * step;
  if (abs(ball.x) > g.bounds.x || abs(ball.z) > g.bounds.z ||
      g.cover.some(r => (ball.x-r.x)**2+(ball.z-r.z)**2 < (r.r+.21)**2)) {
    g.emit('pop', ball);
    return false;
  }
  const power = models[g.units[ball.owner].model].power * (ball.echo && !ball.enhanced ? .5 : ball.powered ? packTypes.power.factor : 1);
  if (damageFort(g,ball,power)) return false;
  for (const v of g.units) {
    if (!v.hp || v.team === ball.team || v.lift>=.65) continue;
    if (!ends.some(s => hypot(ball.x-v.x-s*cos(v.yaw), ball.z-v.z-s*sin(v.yaw)) < radius + .21)) continue;
    if (v.shield > 0) { g.emit('pop',ball); return false; }
    if (v.guard>0) {
      v.guard=0;
      g.emit('block',v);
      return false;
    }
    const owner = g.units[ball.owner];
    v.lastDamage = Math.min(power,v.hp);
    v.lastEcho = !!ball.echo;
    if (ball.echo) owner.echoDamage += v.lastDamage;
    v.hp -= v.lastDamage;
    v.hit = .2;
    owner.hits++;
    g.emit('hit', v);
    if (!v.hp) {
      if (g.tide) land(v);
      owner.points++;
      g.emit('out',v);
    }
    return false;
  }
  return true;
}

function resolve(g) {
  if (g.mode==='brawl') standings(g,step);
  else resolveDuel(g);
  if (g.winner || g.spectating) return;
  const active = g.units[g.active];
  if (active.hp || active.respawn) return;
  const next = g.units.filter(u => u.team === g.team && u.hp)
    .sort((a,b) => b.hp - a.hp)[0];
  g.active = next.id;
  next.gas = next.speed = 0;
  g.emit('relay', next);
}

function resolveDuel(g) {
  const duck = teamStats(g, 'duck'), bear = teamStats(g, 'bear');
  const castle = g.mode === 'castle';
  const eliminated = (!duck.alive && (!castle || !g.forts[0].hp)) ||
    (!bear.alive && (!castle || !g.forts[1].hp));
  if (eliminated || g.ticks >= (g.duration + ready) / step) {
    const fort = castle ? g.forts[0].hp - g.forts[1].hp : 0;
    const drivers = duck.alive - bear.alive;
    const score = fort || drivers || duck.hp - bear.hp;
    g.reason = eliminated ? 'eliminated' : fort ? 'castle' : drivers ? 'alive' : score ? 'hp' : 'draw';
    g.winner = score === 0 ? 'draw' : score > 0 ? 'duck' : 'bear';
    g.emit('end', g.units[g.active]);
  }
}

export function play(g, cmd = {}) {
  if (g.winner) return;
  g.time = ++g.ticks * step;
  if (g.ticks <= ready / step) {
    if (Number.isFinite(cmd.mouseAim)) g.units[g.active].aim = cmd.mouseAim;
    return;
  }
  const driver = g.units[g.active], x = driver.x, z = driver.z;
  if (g.mode==='brawl') battlefield(g,g.time-ready+g.offset);
  if (g.mode !== 'relay') {
    if (cmd.order && g.bases.length && (!g.finale || g.coordinated) && !g.spectating) command(g,cmd.order);
    replay(g,cmd.echo && !g.intermission,step,toss);
    if (g.mode==='brawl') {
      g.focus = rallyPoint(g);
      for (const state of g.botTapes) {
        const captain = g.units[state.id];
        const cast = !state.echoCooldown && state.tape.length>=4/step && state.tape.some(frame=>frame.fired);
        replay(g,cast,step,toss,state,captain);
      }
    }
  }
  patrol(g,step);
  if (g.coordinated) planCrew(g);
  for (const u of g.units) if (u.hp) drive(g, u, cmd);
  const live = g.units.filter(u => u.hp);
  for (let i = 0; i < live.length; i++)
    for (let j = i+1; j < live.length; j++) separate(g, live[i], live[j]);
  g.orbs = g.orbs.filter(b => advance(g, b));
  if (g.bases.length) supplies(g,step,freeSpawn);
  if (g.packs) stepPacks(g,step);
  if (g.mode==='survival') survivalStep(g,step);
  else resolve(g);
  if (g.crewPlan && !g.winner) planCrew(g);
  if (g.ferry?.held.length) releaseDecks(g);
  // Only the driver's own travel after collision resolution makes sound.
  // Ignore lateral bumps, respawn jumps, and momentum left on a disabled car.
  const speed = driver.boost ? driver.burst : driver.speed;
  const travel = (driver.x-x)*cos(driver.yaw) + (driver.z-z)*sin(driver.yaw);
  g.rolling = driver.hp && !g.winner && driver.id === g.active
    ? clamp(travel*Math.sign(speed)/step,0,Math.abs(speed)) : 0;
  if (g.mode !== 'relay') reconcile(g,driver);
}
