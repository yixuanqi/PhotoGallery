// All values here are integer milliseconds. The opponent is the complete
// record frozen at lights-out, not the fastest sectors from separate runs.
export function sectorRows(race,opponent) {
  const base=opponent?.segmentsMs;
  const comparable=base?.length>=race.segmentsMs.length &&
    base.every(ms=>Number.isSafeInteger(ms) && ms>0) &&
    base.reduce((total,ms)=>total+ms,0)===opponent.elapsedMs;
  let atMs=0, reference=0;
  return race.segmentsMs.map((ms,i)=>{
    atMs+=ms;
    if(comparable) reference+=base[i];
    return {index:i,ms,atMs,delta:comparable?ms-base[i]:null,cumulative:comparable?atMs-reference:null};
  });
}

export function deltaText(ms) {
  if(ms===0) return '持平';
  return (ms<0?'−':'+')+(Math.abs(ms)/1000).toFixed(3);
}

export function splitNotice(race,opponent) {
  if(race.status!=='running' || !race.segmentsMs.length) return null;
  const last=sectorRows(race,opponent).at(-1);
  const age=race.elapsedMs-last.atMs;
  return age>=0 && age<2500 ? last : null;
}

export function saveNotice({status,isBest,reason,loading}) {
  switch(status) {
    case 'saving': return '个人最佳保存中…';
    case 'saved': return '个人最佳已保存';
    case 'session': return (isBest?'新最佳':'个人最佳')+' · 仅本次会话有效';
    case 'unchanged': return '保留原个人最佳';
    case 'ineligible': return (reason || '非正式赛段')+' · 不计入个人最佳';
    default: return loading?'读取最佳中…':'';
  }
}
