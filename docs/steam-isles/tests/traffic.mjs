// Optional same-seed traffic sample. Run node tests/traffic.mjs [module directory] [seed count].
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {match,play,ready,step}=await import(pathToFileURL(resolve(process.argv[2]||'bay','match.js')));
const count=Number(process.argv[3]||6);
for (const map of ['isles','ferry']) {
  let samples=0,near=0,stalled=0,packets=0,encounters=0,initial=0;
  for(let seed=13;seed<13+count;seed++) {
    const g=match('duck',seed,'brawl',map);
    g.botTapes.unshift({id:g.active,tape:[],replay:[],echo:null,echoCooldown:0});
    g.active=-1;
    g.units[-1]={id:-1,team:g.team,x:0,z:0,yaw:0,speed:0,hp:1};
    let last=[],first;
    g.emit=(event)=>{if(event==='hit'||event==='impact') first??=g.elapsed; if(event==='pickup') packets++;};
    // Sample every half-second until convergence, before teams are deliberately called to the centre.
    for(let i=0;i<(ready+120)/step&&!g.winner;i++) {
      play(g);
      if(g.elapsed<=0||g.ticks%30!==0) continue;
      for(const u of g.units) {
        if(!u.hp) {last[u.id]=null;continue;}
        const d=g.units.filter(v=>v!==u&&v.hp&&Math.hypot(u.x-v.x,u.z-v.z)<3.05).length;
        const old=last[u.id];
        const stopped=d && old && u.gas>.4 && Math.hypot(u.x-old.x,u.z-old.z)<.42;
        last[u.id]={x:u.x,z:u.z};
        samples++;
        if(d) near++;
        if(d>1) encounters++;
        if(stopped) stalled++;
        assert.ok(Number.isFinite(u.x+u.z+u.yaw));
      }
    }
    initial+=first??120;
  }
  const pct=n=>Number((n*100/samples).toFixed(2));
  console.log({map,seeds:count,samples,near:pct(near),twoNeighbours:pct(encounters),stalled:pct(stalled),firstHitSeconds:(initial/count).toFixed(2),pickups:packets});
}
