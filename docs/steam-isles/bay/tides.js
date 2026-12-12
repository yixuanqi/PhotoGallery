// All lengths are world coordinates. Times exclude the opening countdown.
export const river = {radius:10.5,half:2.8,deck:2.9,span:3.45};
export const convergenceStart = 120, landfall = 190, beaconOpens = 210;
export const withdrawal = 300;
export const beaconRadius = 6.2, captureSeconds = 12, deadline = 360;
export const beamWidth=Math.PI/2, beamSpeed=Math.PI/6, previewTime=5;
const beamEdge=Math.cos(beamWidth/2);
const {abs,hypot,min,max,sign} = Math;
const unit = n => min(1,max(0,n));

// Shallows remain visible between tides. A 5 s warning precedes closure.
// The last minute leaves every approach open for the deciding contest.
export function tideAt(elapsed) {
  const t = elapsed%75;
  const level = elapsed>=withdrawal ? 0 : min(unit((t-25)/10),unit((65-t)/10));
  const deep = max(0,level*2-1)*1.85;
  const phase = !level ? 'low' : t<35 ? 'rising' : t<55 ? 'high' : 'falling';
  const changes = max(1,Math.ceil((t<=30 ? 30 : t<60 ? 60 : 105)-t));
  return {level,deep,phase,changes:elapsed+changes<withdrawal ? changes : 0};
}

export function surface(x,z) {
  const a=abs(x),b=abs(z);
  if (min(a,b)<=river.deck && abs(max(a,b)-river.radius)<=river.span) return 'bridge';
  return abs(hypot(a,b)-river.radius)<=river.half ? 'shallows' : 'grass';
}

export function deckHeight(x,z) {
  const a=abs(x),b=abs(z);
  const clearance = min(river.deck-min(a,b),river.span-abs(max(a,b)-river.radius));
  return .16*unit((clearance+.45)/.9);
}

// The bridge decks extend beyond the deepest band. In the band, the
// smaller absolute coordinate measures distance from the nearest deck axis.
export function passable(x,z,deep,margin=0) {
  return !deep || abs(hypot(x,z)-river.radius)>=deep+margin ||
    min(abs(x),abs(z))<=river.deck-margin;
}
export const bankMargin = deep => Math.min(.91,deep*3);

// A circular waterline under the hull allows a free pivot on shore. Project
// only the obstructed component of travel. A rising tide thus carries a
// stationary driver to the nearest bank without changing their bearing.
export function bankPoint(p,x,z,deep) {
  const r = hypot(x,z),d = r-river.radius;
  const axis = min(abs(x),abs(z)), margin = bankMargin(deep);
  const width = river.deck-margin;
  if (axis<=width) return {x,z};
  const before = hypot(p.x,p.z)-river.radius;
  const crossed = before*d<0 && min(abs(p.x),abs(p.z))>width;
  if (!crossed && abs(d)>=deep+margin) return {x,z};
  if (!crossed && axis-width<deep+margin-abs(d)) {
    return abs(x)<abs(z) ? {x:sign(x)*width,z} : {x,z:sign(z)*width};
  }
  const k = (river.radius+(before<0?-1:1)*(deep+margin+.00001))/r;
  return {x:x*k,z:z*k};
}

export function newBeacon(sides,seed=0,chase=true) {
  const scores=Object.fromEntries(sides.map(side=>[side,0]));
  const start=(seed>>>0)%4*Math.PI/2;
  return {open:false,contested:false,team:null,scores,chase,
    start,angle:start,preview:false,litCount:0,scorer:null,rate:0,lightScores:{...scores}};
}

// World angles run clockwise from east. The five-second preview stays
// on the opening bearing, even when rendering is slower than simulation.
export function pointBeam(b,elapsed) {
  b.preview=b.chase && elapsed>=beaconOpens-previewTime && elapsed<beaconOpens;
  b.angle=b.start+max(0,elapsed-beaconOpens)*beamSpeed;
}

export function inBeam(u,angle) {
  const d=hypot(u.x,u.z);
  return d<=beaconRadius && u.x*Math.cos(angle)+u.z*Math.sin(angle)>=d*beamEdge-1e-9;
}

// Count just one tick per team, after all simultaneous hits and returns.
// Replays, destroyed cars and moving castles never count as occupants.
export function claim(g,dt,elapsed) {
  const b = g.beacon;
  if (!b.open) return;
  const present = new Set(), lit = new Set();
  for (const u of g.units) {
    if (!u.hp || hypot(u.x,u.z)>beaconRadius) continue;
    present.add(u.team);
    if (b.chase && inBeam(u,b.angle)) lit.add(u.team);
  }
  b.litCount=lit.size;
  b.contested = present.size>1;
  b.team = present.size===1 ? present.values().next().value : null;
  b.scorer = b.team || (b.contested && lit.size===1 ? lit.values().next().value : null);
  b.rate = b.team ? 1 : b.scorer ? .25 : 0;
  if (b.scorer) {
    // Quantise to quarter-ticks. A normal tick and a beam tick never stack.
    const team=b.scorer, scale=4/dt;
    const before=Math.round(b.scores[team]*scale);
    const after=min(captureSeconds*scale,before+b.rate*4);
    b.scores[team]=after/scale;
    if (b.contested) b.lightScores[team]=(Math.round(b.lightScores[team]*scale)+after-before)/scale;
    if (after>=captureSeconds*scale) {
      g.reason='beacon';
      g.winner=team;
      return;
    }
  }
  if (elapsed<deadline) return;
  const live = g.bases.filter(base=>!base.out);
  const best = max(...live.map(base=>b.scores[base.team]));
  const top = live.filter(base=>best-b.scores[base.team]<1e-8);
  g.reason='control';
  g.winner=top.length===1 ? top[0].team : 'draw';
}
