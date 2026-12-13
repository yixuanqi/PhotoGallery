import { RULES } from './rules.js';

// Rolling entry and standing-start times are different exercises. A short
// practice stores one duration, never gates, full-run frames or ghost data.
export function createSectorScore({stage, speed, storage, testEnabled}) {
  const memory = new Map();
  const allowed = stage.mode==='sector' && !testEnabled && speed===3.4;
  const keyFor = device => JSON.stringify(['rc-sector-v1',stage.id,stage.rev,RULES.rev,
    'flying','songxi-01',speed,RULES.solver,device,'chase']);
  let current, priorVelocity;

  function read(key) {
    if (!allowed) return null;
    const cached=memory.get(key);
    try {
      const value=Number(storage?.getItem(key));
      if (Number.isSafeInteger(value) && value>0 && value<=RULES.timeoutSteps*1000/RULES.hz &&
          (!cached || value<=cached.ms)) memory.set(key,{ms:value,saved:true});
    } catch { /* Private or blocked storage retains only this page's result. */ }
    return memory.get(key)?.ms??null;
  }
  function start(runId,device) {
    const key=keyFor(device), previousMs=read(key);
    current={key,runId,device,drove:false,closed:false,info:{previousMs,bestMs:previousMs,
      entrySpeed:null,isBest:false,status:allowed?'idle':'ineligible'}};
    priorVelocity=null;
  }
  function invalidate() {
    if (current.closed) return;
    current.info.status='ineligible';
    current.info.previousMs=current.info.bestMs=null;
  }
  function drive(input,source) {
    if (current.closed || !(input.throttle || input.steering || input.brake)) return;
    if (current.device!==source) {
      invalidate();
      return;
    }
    current.drove=true;
  }
  function sample(velocity,events) {
    if (current.closed || current.info.entrySpeed!==null) return;
    for (const e of events) {
      if (e.type!=='gate' || e.id!==stage.gates[0].id) continue;
      if (priorVelocity && e.alpha>0 && e.alpha<=1) {
        const x=priorVelocity.x+(velocity.x-priorVelocity.x)*e.alpha;
        const z=priorVelocity.z+(velocity.z-priorVelocity.z)*e.alpha;
        if (Number.isFinite(x) && Number.isFinite(z)) current.info.entrySpeed=Math.hypot(x,z);
      }
    }
    priorVelocity={x:velocity.x,z:velocity.z};
  }
  function finish({runId,elapsedMs,gates,status}) {
    const {key,info}=current;
    if (current.closed || current.runId!==runId) return;
    current.closed=true;
    if (!allowed || !current.drove || info.status==='ineligible' || status!=='finished' ||
        info.entrySpeed===null || !Number.isSafeInteger(elapsedMs) || elapsedMs<=0 ||
        elapsedMs>RULES.timeoutSteps*1000/RULES.hz || gates.length!==stage.gates.length ||
        gates.some((g,i)=>g.id!==stage.gates[i].id || !Number.isSafeInteger(g.atMs) ||
          (i?g.atMs<=gates[i-1].atMs:g.atMs!==0)) || gates.at(-1).atMs!==elapsedMs) {
      info.status='ineligible';
      return;
    }
    const best=read(key);
    if (best!==null && best<=elapsedMs) {
      info.bestMs=best;
      info.status=memory.get(key).saved?'unchanged':'session';
      return;
    }
    info.bestMs=elapsedMs;
    info.isBest=true;
    const record={ms:elapsedMs,saved:false};
    memory.set(key,record);
    try {
      if (storage) {
        storage.setItem(key,String(elapsedMs));
        record.saved=true;
      }
    } catch { /* Still usable on R. */ }
    info.status=record.saved?'saved':'session';
  }
  start(0,'keyboard');
  return {start,sample,drive,finish,invalidate,view:()=>({...current.info})};
}
