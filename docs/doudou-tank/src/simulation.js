import { levels } from './levels.js';
import { dt, drive, vehicle } from './physics.js';
import { makeFlock, follow } from './flock.js';

export function createGame(id,sound=()=>{}) {
  const level=levels[id];
  return {level,player:vehicle(level,level.start),ducks:makeFlock(level),
    time:0, tilt:0, omega:0, won:false, checkpoint:0, sound};
}

export function recover(g) {
  const fresh=createGame(g.level.id,g.sound);
  if(g.checkpoint) {
    fresh.player.x=0;
    fresh.player.y=g.level.height;
    fresh.ducks.forEach((d,i)=>Object.assign(d,{stage:2,x:1.14-i*1.14,y:g.level.height}));
    fresh.checkpoint=1;
  }
  Object.assign(g,fresh);
}

export function whistle(g) {
  for(const d of g.ducks)d.call=1;
  g.sound('call');
}

export function step(g,x=0,z=0) {
  if(g.won)return;
  g.time+=dt;
  const previous=g.tilt;
  drive(g,x,z);
  if(Math.abs(previous)<.92 && Math.abs(g.tilt)>=.92)g.sound('wood');
  follow(g);
}
