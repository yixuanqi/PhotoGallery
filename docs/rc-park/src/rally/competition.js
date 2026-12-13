import { RULES } from './rules.js';
import { SS01 } from './stage.js';

// Change the solver tag when the physical model changes. Orbit and the two
// photographic framing options all use the same chase driving view.
export function groupKey({stage, speed}, device) {
  return JSON.stringify(['rally-pb-1', 'standing', stage.id, stage.rev, RULES.rev,
    'songxi-01', 'stock-A', speed, RULES.solver, RULES.hz, device, 'chase']);
}

function summary(record) {
  if (!record) return null;
  return {
    elapsedMs:record.elapsedMs,
    gates:record.gates.map(({id,atMs})=>({id,atMs})),
    segmentsMs:record.segmentsMs.slice()
  };
}

// Only the store sees the full candidate. The frozen opponent belongs to the
// current start, even when an earlier run completes an async transaction.
export function createCompetition({stage, speed, testEnabled, practice, store, valid}) {
  const official = !testEnabled && !practice && stage.id===SS01.id && speed===3.4;
  const groups = new Map();
  let run = null;

  function group(device) {
    if (groups.has(device)) return groups.get(device);
    const key = groupKey({stage,speed},device);
    const slot = {key, loading:official, best:null, volatile:false};
    groups.set(device,slot);
    if (official) store.load(key).then(best=>{
      if (best && (!slot.best || best.elapsedMs<slot.best.elapsedMs)) {
        slot.best=best;
        slot.volatile=false;
      }
    }).catch(()=>{}).finally(()=>{slot.loading=false;});
    return slot;
  }
  const keyboard = group('keyboard');
  group('gamepad');

  function start(runId,device='keyboard') {
    const slot=group(device);
    run = {runId, device, slot, opponent:slot.best, drove:false, closed:false,
      isBest:false, status:official?'idle':'ineligible', reason:official?null:'非正式赛段'};
  }
  function invalidate(reason) {
    if (!run || run.closed || run.reason) return;
    run.status='ineligible';
    run.opponent=null;
    run.reason=reason;
  }
  function drive({steering, throttle, brake},source) {
    if (!run || run.closed || run.reason || !(steering || throttle || brake)) return;
    if (source!==run.device) return invalidate('操控设备已切换');
    run.drove=true;
  }
  function finish(race,trajectory) {
    const item=run;
    if (!item || item.closed || race.runId!==item.runId) return;
    const {slot}=item;
    const record = {key:slot.key,...summary(race),trajectory};
    if (!item.reason && (!item.drove || race.status!=='finished' ||
        trajectory?.runId!==race.runId || !valid(slot.key,record))) invalidate('本趟记录不完整');
    item.closed=true;
    if (item.reason) return;
    if (slot.best && slot.best.elapsedMs<=record.elapsedMs) {
      item.status=slot.volatile?'session':'unchanged';
      return;
    }
    slot.best=record;
    slot.volatile=true;
    item.isBest=true;
    item.status='saving';
    function update({best,saved,written}) {
      if (!saved || !best) {item.status='session';return;}
      if (!slot.best || best.elapsedMs<=slot.best.elapsedMs) {
        slot.best=best;
        slot.volatile=false;
      }
      item.isBest=written ?? best.elapsedMs===record.elapsedMs;
      item.status=item.isBest?'saved':'unchanged';
    }
    store.submit(slot.key,record).then(update).catch(()=>{item.status='session';});
  }
  function view() {
    const slot=run?.slot??keyboard;
    return {loading:slot.loading, device:run?.device??'keyboard', status:run?.status??'idle',
      opponent:summary(run?run.opponent:slot.best), reason:run?.reason??null, isBest:run?.isBest??false};
  }
  return {start,drive,invalidate,finish,view,opponentTrace:()=>run?.opponent?.trajectory??null};
}
