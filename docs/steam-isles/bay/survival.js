import { models } from './expedition.js?v=0.12.0';
import { clearReplay } from './tactics.js?v=0.12.0';

const rest = 3, repair = 30;
function lineup(wave) {
  if (wave===1) return ['standard'];
  if (wave===2) return ['swift','swift'];
  if (wave===3) return ['heavy','standard'];
  if (wave%5===0) return ['heavy','swift','heavy'];
  return wave%2 ? ['standard','heavy','swift'] : ['swift','standard','swift'];
}

// Pick the far shore. Keep space for a late dash into one of the announced
// positions. All six possible starts are outside each map's obstacle belt.
function entrances(g,wave) {
  const p = g.units[g.active];
  const far = p.x>0 ? -1 : 1;
  const squad = lineup(wave);
  const rows = squad.length===2 ? [-6.6,6.6] : [0,-7.3,7.3];
  return squad.map((model,i)=>({x:far*13.8,z:rows[i],model}));
}

function deploy(g) {
  const p = g.units[g.active];
  const rivals = g.units.filter(u=>u.team!==p.team);
  const strength = Math.min(1,.45+(g.wave-1)*.075);
  for (const [i,u] of rivals.entries()) {
    const point = g.incoming[i];
    u.present = !!point;
    if (!point) continue;
    const {model,x,z} = point;
    const yaw = x>0 ? Math.PI : 0;
    const hp = Math.ceil(models[model].hp*strength/5)*5;
    Object.assign(u,{model,x,z,yaw,aim:yaw,hp,maxHp:hp,speed:0,distance:0,
      hit:0,shot:0,think:0,gas:0,course:yaw,wait:1+i*.25,side:i===1?-1:1,
      points:0,hits:0});
  }
  g.incoming = [];
}

export function startSurvival(g) {
  g.wave = 1;
  g.cleared = 0;
  g.intermission = 0;
  for (const u of g.units) {
    u.present = u.id===g.active;
    if (!u.present) u.hp = 0;
  }
  g.incoming = entrances(g,1);
  deploy(g);
}

export function survivalStep(g,dt) {
  const p = g.units[g.active];
  if (!p.hp) {
    g.winner = p.team==='duck'?'bear':'duck';
    g.reason = 'survival';
    g.emit('end',p);
    return;
  }
  if (g.intermission) {
    // Move a warning before deployment, then leave it fixed for the last
    // 0.3 s. Even a dash at 17 units/s can't close the whole 8-unit gap.
    if (g.intermission>.3) {
      for (const point of g.incoming) {
        if (Math.hypot(p.x-point.x,p.z-point.z)<8) point.x *= -1;
      }
    }
    g.intermission = Math.max(0,g.intermission-dt-1e-10);
    if (!g.intermission) {
      g.wave++;
      deploy(g);
      g.emit('wave',p);
    }
    return;
  }
  if (g.units.some(u=>u.team!==p.team && u.hp)) return;
  g.cleared = g.wave;
  g.intermission = rest;
  g.orbs.length = 0;
  clearReplay(g);
  g.repaired = Math.min(repair,p.maxHp-p.hp);
  p.hp += g.repaired;
  g.incoming = entrances(g,g.wave+1);
  g.emit('clear',p);
}

// Compare waves first, then knockouts within the last wave. No match state
// or old trial saves are written. The game also works with storage disabled.
const recordKey = (mapId,model) => 'steam-isles.survival.v1.'+mapId+'.'+model;

export function bestRun(mapId,model) {
  try {
    const r = JSON.parse(localStorage.getItem(recordKey(mapId,model)));
    if (r && [r.cleared,r.kills].every(n=>Number.isSafeInteger(n) && n>=0)) {
      return {cleared:r.cleared,kills:r.kills};
    }
  } catch {}
  return {cleared:0,kills:0};
}

export function saveRun(g) {
  const before = bestRun(g.mapId,g.model);
  const kills = g.units[g.active].points;
  if (before.cleared>g.cleared || before.cleared===g.cleared && before.kills>=kills) return before;
  const record = {cleared:g.cleared,kills};
  try { localStorage.setItem(recordKey(g.mapId,g.model),JSON.stringify(record)); }
  catch { return null; }
  return record;
}
