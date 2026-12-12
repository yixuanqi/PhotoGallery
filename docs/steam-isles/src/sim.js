import { drive, dt, distance, seat } from './drive.js';
import { enemies, combat } from './combat.js';
export { dt };
export const pressed=(p,x,z)=>!!p&&Math.hypot(p.x-x,p.z-z)<=.65;
export const plateDown=(g,b)=>pressed(g.p,b.x,b.z)||pressed(g.ghost,b.x,b.z);
const makePlate=(x,name)=>({x,z:0,name});

export function newTrial(emit=()=>{}) {
  const g={emit,ticks:0,stage:0,mode:'stay',casts:0,retries:0};
  resetAt(g,-10);
  return g;
}

function resetAt(g,x){
  g.p={x,z:0,yaw:0,aim:0,speed:0,rolling:0,travel:0,pressure:3,rest:0,hp:100,
    shot:0,cool:0,burst:0,invul:0,slow:0};
  g.outcome=null;
  advance(g,g.stage);
}
export function retry(g){
  g.retries++;
  resetAt(g,[-10,-5.5,-.5,4][g.stage]);
}

export function advance(g,stage) {
  g.stage=stage;g.age=0;
  g.foes=enemies(stage);
  g.zones=[];g.balls=[];g.history=[];g.cursor=0;g.ghost=null;
  g.p.pressure=3;g.p.travel=0;g.p.rest=0;
  g.p.hp=Math.min(100,g.p.hp+25);
  g.p.shot=g.p.slow=0;
  g.plates=stage===0?[makePlate(-6,'B')]:stage===2?[makePlate(1,'A'),makePlate(4,'B')]:
    stage===3?[makePlate(5,'消音')]:[];
  g.need=stage===2?60:240;
  g.held=0;g.silenced=false;g.lit=stage!==3;
}

export function historyAt(g,offset=0) {
  return g.history[(g.cursor-g.history.length+offset+361)%361];
}
export function echoBlock(g) {
  if (g.ghost) return '回声中';
  if (g.p.pressure<2) return '需两格汽压';
  if (g.mode==='replay' && g.history.length<361) return '记录中';
  return '';
}
export function overlapReady(g) {
  if(g.stage!==2 || g.mode!=='replay'||echoBlock(g))return false;
  for(const [i,b] of g.plates.entries()){
    if(!pressed(g.p,b.x,b.z)) continue;
    const other=g.plates[1-i];
    for(let j=0;j<g.need;j++) if(!pressed(historyAt(g,j),other.x,other.z)) return false;
    return true;
  }
  return false;
}
function remember(g,cmd) {
  const p=g.p;
  g.history[g.cursor]={x:p.x,z:p.z,yaw:p.yaw};
  g.cursor=(g.cursor+1)%361;
  if (cmd.swap) {
    if(g.ghost) g.emit('busy',p);
    else {g.mode=g.mode==='stay'?'replay':'stay';g.emit('switch',p);}
  }
  if(cmd.echo) {
    if(echoBlock(g))g.emit('blocked',p);
    else {
      const replay=g.mode==='replay';
      const path=replay?Array.from({length:361},(_,i)=>historyAt(g,i)):null;
      g.ghost={x:p.x,z:p.z,yaw:p.yaw,mode:g.mode,path,age:0,life:replay?360:480,touched:new Set()};
      g.casts++;p.pressure-=2;
      if(replay) Object.assign(g.ghost,path[0]);
      g.emit('echo',g.ghost);
    }
  }
  const e=g.ghost;
  if(e?.path)Object.assign(e,e.path[e.age]);
}

export function step(g,cmd={}) {
  if(g.outcome)return;
  g.ticks++;g.age++;
  const p=g.p;
  for(const k of ['shot','cool','burst','invul','slow'])if(p[k])p[k]--;
  drive(g,cmd);
  remember(g,cmd);
  if(g.stage===3){
    const t=(g.age-1)%1200;
    if(!t)g.silenced=false;
    g.lit=t>=600&&t<960&&!g.silenced;
  }
  const holding=g.lit&&g.plates.length&&g.plates.every(b=>plateDown(g,b));
  g.held=holding?g.held+1:0;
  const completed=g.held===g.need;
  if(completed)g.emit('ready',g.plates.at(-1));
  const silence=completed&&g.stage===3;
  if(silence){g.silenced=true;g.lit=false;}
  combat(g,cmd,silence);
  if(g.ghost && ++g.ghost.age>=g.ghost.life)g.ghost=null;
  if(p.hp<=0) {g.outcome='down';g.emit('down',p);return;}
  if(g.stage===0&&completed)advance(g,1);
  else if(g.stage===1&&!g.foes.length) {g.emit('ready',p);advance(g,2);}
  else if(g.stage===2&&completed){
    // All successful pairs leave the real vehicle at A or B, clear of the seat.
    if(distance(p,seat)>2)advance(g,3);
  }else if(g.stage===3&&!g.foes.length){g.outcome='won';g.emit('win',p);}
}
