import {ferryPassable} from './ferry.js?v=0.13.0';
import {river} from './tides.js?v=0.13.0';

// A pack modifies its own driver, or that driver's castle, never the chassis
// specification. Cooldowns and movement use the same multipliers as the HUD.
export const packTypes={
  speed: {name:'疾风',color:'#16ba90',symbol:'»',seconds:10,factor:1.35,tip:'移速 +35%'},
  rapid: {name:'闪电',color:'#f4a315',symbol:'ϟ',seconds:9,factor:1.6,tip:'射速 +60%'},
  power: {name:'星火',color:'#f15b42',symbol:'✦',seconds:8,factor:1.5,tip:'伤害 +50%'},
  shield:{name:'守护',color:'#5980ef',symbol:'♜',seconds:10,factor:.4,tip:'己方城堡减伤 60%'},
};
export const packInterval=20, pickupRadius=1.8;
const kinds=Object.keys(packTypes);
const {abs,hypot,imul}=Math;

function home(g,u) {
  return g.forts.find(f=>f.team===u.team);
}

export function canCollect(g,u,pack) {
  if (g.mode!=='brawl' || !u.hp || u.echo || g.units[u.id]!==u) return false;
  if (pack.kind!=='shield') return !u.buff;
  const fort=home(g,u);
  return !g.finale && fort?.hp>0 && !fort.ward;
}

// Signed offsets from the main road, rotated through the four home shores.
// Only the outer bank is used. No pickup can drown or trap someone on a
// retracting bridge. Keep a full vehicle's turning circle around each spot.
function open(g,{x,z}) {
  if (abs(x)>g.bounds.x-2 || abs(z)>g.bounds.z-2 ||
      hypot(x,z)<river.radius+river.half+2 || !ferryPassable(g.ferry,x,z,2)) return false;
  if (g.cover.some(p=>hypot(p.x-x,p.z-z)<p.r+2)) return false;
  if (!g.finale && g.forts.some(f=>f.hp && hypot(f.x-x,f.z-z)<f.r+2)) return false;
  return !g.units.some(v=>v.hp && hypot(v.x-x,v.z-z)<2.5);
}

function rotate(i,x,z) {
  if (i>=2) { x=-x; z=-z; }
  return i%2 ? {x:-z,z:x} : {x,z};
}

function refresh(g) {
  // This stream has no effect on initiative, AI decisions or aim. Every four
  // waves each shore has offered each kind once, even if a pack was missed.
  const wave=g.packWave++;
  let state=(g.seed ^ 0xe0852367 ^ imul(1+(wave>>2),0x9e3779b9))>>>0;
  const next=()=>((state=(imul(state,1664525)+1013904223)>>>0)/4294967296);
  const shuffle=items=>{
    for (let i=items.length-1;i>0;i--) {
      const j=Math.floor(next()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  };
  const deck=shuffle([...kinds]);
  state^=imul(wave+1,0x85ebca6b);
  const sign=next()<.5 ? -1 : 1;
  // Start within sight of the player and move the action back towards the
  // crossings in late game, when most of the drivers have left home.
  const lanes=[[17,5],[17,-5],[18,8],[15.5,-4.2],[19,-9]];
  // Keep the castle's own approach clear while it is crossing the ring.
  if (!g.converging || g.beacon.open) lanes.push([16,0]);
  if (wave && !g.converging) lanes.push([28,12],[28,-12],[22,10]);
  shuffle(lanes);
  // A convoy can occupy every landing on one shore during the crossing.
  // Keep that shore's reward on a free stretch of the approach behind it.
  lanes.push([20.5,6.5],[20.5,-6.5],[22,10],[22,-10],[28,12],[28,-12],[31,14],[31,-14]);
  const canGuard=!g.finale && g.forts.some(f=>f.hp);
  g.packs.length=0;
  for (let i=0;i<4;i++) {
    let kind=deck[(i+wave)%4];
    if (!canGuard && kind==='shield') kind=deck[(i+wave+1)%4];
    for (const [d,l] of lanes) {
      const point=rotate(i,d,l*sign);
      if (!open(g,point)) continue;
      g.packs.push({id:wave*4+i,kind,...point});
      break;
    }
  }
  g.packTime=packInterval;
}

export function initPacks(g) {
  if (g.mode!=='brawl') return;
  g.packs=[];
  g.packWave=0;
  for (const u of g.units) u.buff=null;
  for (const f of g.forts) f.ward=0;
  refresh(g);
}

export function stepPacks(g,dt) {
  if (!g.packs || dt<=0 || g.winner) return;
  for (const u of g.units) {
    if (u.buff && (!u.hp || (u.buff.left-=dt)<1e-8)) u.buff=null;
  }
  for (const f of g.forts) {
    if (f.ward) f.ward=f.hp && !g.finale && f.ward>dt+1e-8 ? f.ward-dt : 0;
  }
  g.packTime-=dt;
  if (g.packTime<1e-8) refresh(g);
  for (let i=g.packs.length-1;i>=0;i--) {
    const pack=g.packs[i];
    if (pack.kind==='shield' && (g.finale || !g.forts.some(f=>f.hp))) {
      g.packs.splice(i,1);
      continue;
    }
    // Compare all drivers after movement. A tied pickup rotates priority
    // with the pack id rather than always giving it to the first team.
    let owner, best=pickupRadius**2;
    for (const u of g.units) {
      const d=(u.x-pack.x)**2+(u.z-pack.z)**2;
      if (d>best || !canCollect(g,u,pack)) continue;
      if (d===best && owner && (u.id+pack.id)%g.units.length>(owner.id+pack.id)%g.units.length) continue;
      best=d;
      owner=u;
    }
    if (!owner) continue;
    const {kind}=pack, left=packTypes[kind].seconds;
    if (kind==='shield') home(g,owner).ward=left;
    else owner.buff={kind,left};
    g.packs.splice(i,1);
    g.emit('pickup',{...pack,team:owner.team,owner:owner.id});
  }
}
