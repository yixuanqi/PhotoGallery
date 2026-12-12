import { leafDelay } from './traits.js?v=0.12.0';
import { landfall } from './tides.js?v=0.12.0';

// The live tape keeps recording during a replay. Frames are
// immutable so the replay keeps its original timing as the window moves on.
export const echoLimit = 4, echoMinimum = 1, echoDelay = 12;
export const cooldown=(mode,team)=>mode==='brawl' && team==='squirrel' ? leafDelay : echoDelay;

export function record(g,u,fired,dt) {
  g.tape.push({x:u.x,z:u.z,yaw:u.yaw,aim:u.aim,speed:u.speed,
    distance:u.distance,shot:u.shot,lift:u.lift||0,fired});
  if (g.tape.length > Math.round(echoLimit/dt)) g.tape.shift();
}

function fade(g,state) {
  if (state.echo) g.emit('fade',state.echo);
  state.echo = null;
  state.replay = [];
}

export function replay(g,cast,dt,toss,state=g,driver=g.units[g.active]) {
  state.echoCooldown = Math.max(0,state.echoCooldown-dt-1e-10);
  if (state.echo && state.echo.cursor === state.replay.length) fade(g,state);
  if (cast && driver.hp && !state.echoCooldown && state.tape.length*dt >= echoMinimum) {
    state.replay = state.tape.slice();
    state.echo = {id:driver.id,team:driver.team,model:driver.model,hit:0,trail:[],
      cursor:0,duration:state.replay.length*dt};
    state.echoCooldown = cooldown(g.mode,driver.team);
    if (g.mode==='brawl' && driver.team==='squirrel') state.echo.enhanced=true;
    driver.casts++;
  }
  const e = state.echo;
  if (!e) return;
  const frame = state.replay[e.cursor];
  Object.assign(e,frame);
  e.remaining = (state.replay.length-e.cursor)*dt;
  e.trail.push({x:e.x,z:e.z});
  if (e.trail.length > Math.round(.6/dt)) e.trail.shift();
  e.cursor++;
  if (e.cursor === 1) g.emit('echo',e);
  if (frame.fired) toss(g,e,true);
}

// The player gives an order to the team. Never turn the player's own hull,
// and never let a change of driver carry the previous driver's path across.
export function command(g,taps = 0) {
  const home = g.forts.find(f=>f.team===g.team);
  const orders = ['auto'];
  if (g.coordinated && g.elapsed>=landfall) orders.push('chase');
  if (!g.finale) {
    orders.push('attack');
    if (home.hp) orders.push('defend');
  }
  const before = g.order;
  const index = Math.max(0,orders.indexOf(before));
  g.order = orders[(index+Number(taps))%orders.length];
  for (const u of g.units) {
    if (u.team !== g.team) continue;
    const task = u.hp && u.id !== g.active ? g.order : 'auto';
    if (u.task !== task) {
      u.task = task;
      u.think = 0;
    }
  }
  if (taps && g.order !== before) g.emit('order',g.units[g.active]);
}

export function clearReplay(g,state=g) {
  state.tape.length = 0;
  if (state.echo) fade(g,state);
}

export function reconcile(g,previous) {
  for (const state of g.botTapes) {
    if (!g.units[state.id].hp || g.winner) clearReplay(g,state);
  }
  if (!previous.hp || previous.id !== g.active || g.winner) clearReplay(g);
  // A castle can fall on the same tick as a handoff or a revival.
  if (!g.winner && g.bases.length && g.order !== 'auto') command(g);
}

// Crossing the centre with a replay creates a window for a coordinated push.
export function jointAttack(g) {
  if (g.mode==='brawl') return !!(g.focus && g.echo && Math.hypot(g.focus.x-g.echo.x,g.focus.z-g.echo.z)<16);
  return g.order === 'attack' && !!g.echo && g.forts.some(f=>
    f.team !== g.team && f.hp && f.x*g.echo.x > 0);
}

// Steer and pick a target independently. A defender can fire while returning
// to its post. Attackers use opposite lanes, then converge on the same fort.
export function directive(g,u,blocks) {
  const own = g.forts.find(f=>f.team===u.team);
  const other = g.forts.find(f=>f.team!==u.team);
  const sign = Math.sign(other.x);
  const wing = g.units.find(v=>v.team===u.team && v.id!==g.active)===u ? -1 : 1;
  const foes = g.units.filter(v=>v.team!==u.team && v.hp);
  const near = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  if (u.task === 'defend') {
    const post = {x:own.x+sign*3.45,z:own.z*.62+wing*3.6,patrol:true};
    const risk = v => near(v,own)+(blocks(u,v)?7:0);
    const target = foes.filter(v=>near(v,own)<15).sort((a,b)=>risk(a)-risk(b))[0];
    return {goal:post,target};
  }
  const focus = v => v.hp+(v.shield?110:0)+near(v,other)*.4;
  if (!other.hp) {
    const target = foes.sort((a,b)=>focus(a)-focus(b))[0];
    return {goal:target,target};
  }
  // A close opponent can break the charge. Fight past it instead of firing
  // blindly at a distant or covered castle, then resume the shared target.
  const together = jointAttack(g) && near(u,other)<17 && !blocks(u,other);
  const threat = !together && foes.filter(v=>!v.shield && near(u,v)<8 && !blocks(u,v))
    .sort((a,b)=>near(u,a)-near(u,b))[0];
  const target = threat || other;
  if (u.x*sign < 0 && Math.abs(u.z)>2.4) {
    const goal = {x:sign*1.8,z:wing*7.8,patrol:true};
    return {goal,target};
  }
  return {goal:target,target};
}
