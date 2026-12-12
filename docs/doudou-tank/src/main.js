import { createGame, step, recover, whistle } from './simulation.js';
import { dt } from './physics.js';
import { createView } from './view.js';

const view=createView(document.getElementById('world'));
let g=createGame(1);
let last=performance.now(),acc=0;
const keys=new Set();
window.addEventListener('keydown',e=>{
  if(e.code==='Enter' && g.won)g=createGame(g.level.id%3+1);
  keys.add(e.code);
  if(e.code==='Space')whistle(g);
  if(e.code==='KeyR')recover(g);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
const pressed=(a,b)=>Number(keys.has(a)||keys.has(b));
function tick(now) {
  const elapsed=Math.min(.2,(now-last)/1000);
  last=now;
  acc+=elapsed;
  const x=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft');
  const z=pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp');
  while(acc>=dt) {step(g,x,z);acc-=dt}
  view.render(g,elapsed);
  requestAnimationFrame(tick);
}
if(location.search.includes('inspect'))window.readGame=()=>structuredClone({...g,sound:null,stats:view.stats()});
requestAnimationFrame(tick);
