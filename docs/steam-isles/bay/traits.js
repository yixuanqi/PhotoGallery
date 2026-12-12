// Wind Chime Isles only. Space shares the vehicle's normal dash clock.
// Q still uses a single tape and a single active replay for the whole team.
export const driftTime=.60, guardTime=1.35, leapTime=.40, leafDelay=10;
export const traits={
  duck:{name:'踏浪漂行',key:'空格',note:'漂行时转向更快，穿过浅滩不减速'},
  bear:{name:'蜂蜜护盾',key:'空格',note:'短冲后 '+guardTime+' 秒内挡一次命中，开火也保留'},
  rabbit:{name:'弹跳冲刺',key:'空格',note:'跃出更远，腾空时躲过彩弹'},
  squirrel:{name:'松果回声',key:'Q',note:'分身保留全部威力，冷却缩短至 '+leafDelay+' 秒'},
};

export function land(u) {
  u.drift=u.guard=u.leap=u.lift=0;
  u.slideYaw=u.yaw;
}

export function burst(g,u,gas,delay) {
  u.dash=delay;
  u.boost=.19;
  const sign=gas<0?-1:1;
  u.burst=sign*17;
  if (g.mode==='brawl') {
    if (u.team==='duck') {
      u.drift=driftTime;
      u.slideYaw=u.yaw;
      u.boost=driftTime;
    } else if (u.team==='bear') u.guard=guardTime;
    else if (u.team==='rabbit') {
      u.leap=u.boost=leapTime;
      u.burst=sign*12.5;
    }
  }
  if (g.active===u.id) g.dashes++;
  g.emit('boost',u);
}

export function tickTrait(u,dt) {
  u.drift=Math.max(0,u.drift-dt-1e-10);
  u.guard=Math.max(0,u.guard-dt-1e-10);
  u.leap=Math.max(0,u.leap-dt-1e-10);
  const t=u.leap/leapTime;
  u.lift=6*t*(1-t);
}

// Turn the hull under the drifting car. Bring its velocity back in line
// gently as the drift runs out, without steering the hull for the driver.
export function glide(u,yaw,dt) {
  const t=u.drift/driftTime;
  u.slideYaw+=(yaw-u.slideYaw)*(1-Math.exp(-dt*(6+14*(1-t))));
  u.burst=Math.sign(u.burst)*(5+12*t*t);
  return u.slideYaw;
}

// Each seat has a different appetite for closing the gap. The defender
// keeps a reserve for trouble, the wing takes opportunities on open roads.
const drivers=[
  {orbit:12,push:11,turn:.45},
  {orbit:11.8,push:8,turn:.52},
  {orbit:12.6,push:15,turn:.32},
];
export const personality=u=>drivers[u.id%3];

// Give the two mobile crews room to swing around on an approach, then
// let them carry their momentum into a tighter turn at the objective.
export function orbitDistance(u) {
  const normal=personality(u).orbit;
  return normal+(u.team==='rabbit' || u.team==='duck' ? -1 : .45);
}

export function tryBurst(g,u,goal,dist,hazards,delay) {
  if (u.dash || u.shield || !u.gas) return;
  const {push,turn}=personality(u);
  const aligned=Math.cos(u.course-u.yaw)>Math.cos(turn);
  const pressured=hazards.some(b=>{
    const x=u.x-b.x,z=u.z-b.z;
    return x*x+z*z<5*5 && x*b.dx+z*b.dz>0 && Math.abs(x*b.dz-z*b.dx)<1.55;
  });
  const approach=dist>push && !goal.waypoint;
  // Use the same action and cooldown as a human. Don't spend a dash on
  // a bend or run into the river just because the opposite bank is close.
  const use=u.team==='bear' ? pressured :
    u.team==='duck' ? (u.wading && dist>4) || pressured :
    u.team==='rabbit' ? pressured || (goal.patrol && approach) :
    pressured || (approach && (g.echo?.team===u.team || g.botTapes.some(t=>t.echo?.team===u.team)));
  if (use && (aligned || u.team==='rabbit' && pressured)) burst(g,u,1,delay);
}
