// This rig reads the vehicle and the world. It only changes the lens, its
// point of interest and the render ranges of individual foreground objects.
import {rad as RAD, wrap, clamp, nextRate} from './chase-motion.js';

const LOOK = .35, STEPS = 4;
const EDGE_DELAY = .08, FADE = .10, HOLD = .15, RESTORE = .30;
const point = (x, y, z) => ({x,y,z});
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);

// The four solid perimeter boxes extend well above the visible timber rails.
// Treat them as walls, including when the desired eye lies beyond the map.
const fences = [-1,1].flatMap(s => [
  {id:'fence-x'+s, kind:'fence', minX:s*48-.04, maxX:s*48+.04, minZ:-36, maxZ:36, minY:-3, maxY:7},
  {id:'fence-z'+s, kind:'fence', minZ:s*36-.04, maxZ:s*36+.04, minX:-48, maxX:48, minY:-3, maxY:7}
]);
const opaque = b => b.kind === 'wall' || b.kind === 'fence';

// Segment against a box expanded by the camera radius. Return entry fraction
// rather than a Boolean so QA can distinguish a graze from a deep obstruction.
function entry(a, b, box, r) {
  let lo = 0, hi = 1;
  for (const axis of ['x','y','z']) {
    const start = a[axis], d = b[axis] - start;
    const lower = box['min'+axis.toUpperCase()] - r - start;
    const upper = box['max'+axis.toUpperCase()] + r - start;
    if (!d) {
      if (lower > 0 || upper < 0) return Infinity;
      continue;
    }
    lo = Math.max(lo, (d > 0 ? lower : upper) / d);
    hi = Math.min(hi, (d > 0 ? upper : lower) / d);
    if (lo > hi) return Infinity;
  }
  return lo;
}

// A single pointer event can cover most of the orbit. Check BOTH the chord
// between presented frames and the interpolated orbit. Adjacent points are
// never more than 8 cm apart along the arc, even while zooming.
function sweep(last, x, z, heading, arm, end, near, radius, ground, hits) {
  const turn = wrap(heading-last.yaw-last.offset);
  const length = Math.abs(turn)*Math.max(last.arm,arm) + Math.abs(last.arm-arm) + Math.hypot(x-last.x,z-last.z);
  const count = Math.max(1,Math.ceil(length/.08));
  const path = [last.eye];
  for (let i=1; i<=count; i++) {
    const t = i/count, u = 1-t;
    const a = heading-u*turn, r = u*last.arm+t*arm;
    const p = i === count ? end : point(u*last.x+t*x-r*Math.sin(a),u*last.eye.y+t*end.y,u*last.z+t*z-r*Math.cos(a));
    if (p.y < ground(p.x,p.z)+radius) return {path,blocked:'terrain'};
    const prev = path[i-1];
    for (const box of near) {
      const f = entry(prev,p,box,radius);
      const chord = i>1 ? entry(last.eye,p,box,radius) : f;
      if (f > 1 && chord > 1) continue;
      hits.push({...box,role:'sweep',segment:i,
        distance:f <= 1 ? f*distance(prev,p) : chord*distance(last.eye,p)});
      return {path,blocked:box.id};
    }
    path.push(p);
  }
  return {path};
}

function probes({x,y,z,heading,frontWheels}, ground) {
  const rays = [point(x,y+.06,z), point(x,y+.15,z)];
  const hub = (u,h,v) => point(u,Math.max(h+.02,ground(u,v)+.04),v);
  for (const w of frontWheels) rays.push(hub(w.x,w.y,w.z));
  for (const w of frontWheels) rays.push(hub(2*x-w.x,2*y-w.y,2*z-w.z));
  const s = Math.sin(heading*RAD), c = Math.cos(heading*RAD);
  rays.push(hub(x-.216*s,y,z-.216*c));
  // The 340 mm outer track extends past the hub rays. A rock can graze the
  // tyre shoulder even while the centre of the wheel is in the clear.
  for (const along of [-.145,.145]) for (const across of [-.17,.17]) {
    rays.push(hub(x+s*along+c*across,y-.04,z+c*along-s*across));
  }
  return rays;
}

export function createChaseVisibility(camera, fades) {
  const world = [...fades.obstacles, ...fences];
  const pending = new Map();
  let last, state;

  function reset() {
    for (const {box} of pending.values()) fades.set(box.id,1);
    pending.clear();
    last = state = null;
  }

  function fade(near, rays, eye, hits, dt) {
    const seen = new Set();
    const lower = point(eye.x,eye.y-.18,eye.z);
    for (const box of near) {
      if (opaque(box)) continue;
      for (const [i, ray] of rays.entries()) {
        // Include the lower wheel silhouette, without letting a single low
        // contact control the arm. Reject empty space between rail posts.
        const end = i < 2 ? eye : lower;
        if (entry(ray,end,box,0) > 1) continue;
        const distance = fades.sightDistance(box,ray,end);
        if (!Number.isFinite(distance)) continue;
        const role = i < 2 ? 'body' : 'edge';
        hits.push({...box, role, probe:i, distance});
        const item = pending.get(box.id) ?? {box, contact:0, clear:0, opacity:1, floor:1};
        item.contact = role === 'body' ? EDGE_DELAY : item.contact + dt;
        item.clear = 0;
        pending.set(box.id,item);
        seen.add(box.id);
        break;
      }
    }
    const faded = [];
    // Opacity compounds front to back. Allocate the same 20% budget across
    // overlapping objects; labels and the painted board are separate layers.
    const budget = seen.size <= 1 ? .2 : 1-.8 ** (1/seen.size);
    for (const [id, item] of pending) {
      if (seen.has(id)) {
        item.floor = Math.min(item.floor,item.box.kind === 'sign' ? 1-Math.sqrt(1-budget) : budget);
        if (item.contact >= EDGE_DELAY)
          item.opacity = Math.max(item.floor,item.opacity-(1-item.floor)*dt/FADE);
      } else {
        item.contact = 0;
        item.clear += dt;
        if (item.clear > HOLD) item.opacity += (1-item.floor)*dt/RESTORE;
        if (item.opacity >= 1-1e-8) {
          item.opacity = 1;
          pending.delete(id);
        }
      }
      fades.set(id,item.opacity);
      if (item.opacity < 1) faded.push({...item.box,opacity:item.opacity});
    }
    return faded;
  }

  function resolve(car, eye, target, dt, ground) {
    const {x,y,z} = car;
    const arm = Math.hypot(eye.x-x,eye.z-z);
    const lead = Math.hypot(target.x-x,target.z-z);
    const yaw = Math.atan2(x-eye.x,z-eye.z);
    const tangent = Math.tan(.5*camera.fov*RAD);
    const radius = Math.max(.1, camera.nearClip*Math.hypot(1,tangent,tangent*camera.aspectRatio));
    const span = Math.max(arm,last?.arm ?? 0) + 2;
    const near = world.filter(b => b.minX < x+span && b.maxX > x-span && b.minZ < z+span && b.maxZ > z-span);
    const hits = [];
    const scale = dt && last ? LOOK / dt : 0;
    const dx = scale && (x-last.x)*scale, dz = scale && (z-last.z)*scale;
    const turn = scale && clamp(wrap(yaw-last.yaw)*scale,-1,1);
    const origin = point(x,y+.06,z);
    const baseY = eye.y;

    // Sweep the desired orbit and its tangent motion, keeping separate the
    // eye's protected volume and the sightline through a fadeable obstacle.
    function plan(offset, record, forecast) {
      const path = [];
      let lift = 0;
      const steps = forecast ? STEPS : 0;
      for (let i=0; i<=steps; i++) {
        const t = i / STEPS, a = yaw + offset + t*turn;
        const p = point(x+t*dx-arm*Math.sin(a),baseY,z+t*dz-arm*Math.cos(a));
        const from = path[i-1] ?? p;
        lift = Math.max(lift,ground(p.x,p.z)+radius+.025-baseY);
        for (const box of near) {
          const hard = opaque(box);
          const start = hard ? point(origin.x+t*dx,origin.y,origin.z+t*dz) : from;
          const margin = radius + (forecast ? .085 : 0);
          const a = entry(start,p,box,margin);
          const b = hard ? entry(from,p,box,margin) : a;
          if (a > 1 && b > 1) continue;
          if (record) hits.push({...box, role:i ? 'sweep':'eye', segment:i,
            distance:a <= 1 ? a*distance(start,p) : b*distance(from,p)});
          const up = box.maxY+margin+.025-baseY;
          if (hard || up > .36) return null;
          lift = Math.max(lift,up);
        }
        path.push(p);
      }
      return {offset,path,lift};
    }

    // Hold the chosen side while clearing a post. Search on the equal-radius
    // arc, so even a wall just behind the truck cannot collapse the boom.
    function around(side) {
      // Refine the first clear angle instead of snapping to 5 degree bins.
      for (let degrees=5; degrees<=180; degrees+=5) {
        let hi = degrees*RAD, lo = hi - 5*RAD;
        let candidate = plan(side*hi,false,true);
        if (!candidate) continue;
        for (let i=0; i<7; i++) {
          const mid = (lo+hi)/2;
          const test = plan(side*mid,false,true);
          if (test) { hi = mid; candidate = test; }
          else lo = mid;
        }
        return candidate;
      }
    }
    let choice = plan(0,true,true);
    if (!choice) {
      if (last && Math.abs(last.offset) > 3*RAD) choice = around(Math.sign(last.offset));
      if (!choice) {
        const left = around(1), right = around(-1);
        choice = left && (!right || left.offset <= -right.offset) ? left : right;
      }
    }

    // Use the final world heading to budget return speed and deceleration.
    // A steering input cannot add another full turn rate to a wall avoidance.
    let offset = choice?.offset ?? last?.offset ?? 0;
    let rate = 0;
    if (last && dt) {
      const base = wrap(last.yaw+last.offset-yaw);
      const delta = wrap(offset-base);
      rate = delta/dt;
      if (offset || last.offset) {
        rate = nextRate(last.rate,delta,dt,72*RAD);
        if (Math.abs(rate*dt-delta)>1e-9) offset = base+rate*dt;
      }
    }
    const current = plan(offset,false,false);
    const p = current?.path[0];
    let lift = choice?.lift ?? 0;
    // Check the car sightline as well as the height of the eye itself.
    // A convex ridge between the two is opaque and cannot be faded out.
    if (p) {
      for (let i=1; i<12; i++) {
        const t = i/12;
        const g = ground(x+t*(p.x-x),z+t*(p.z-z))+.04;
        lift = Math.max(lift,origin.y+(g-origin.y)/t-baseY);
      }
    }
    if (last && dt) lift = last.lift + clamp(lift-last.lift,-.8*dt,1.35*dt);
    lift = Math.max(lift,current?.lift ?? 0);
    if (p) p.y += lift;
    const move = last && p ? sweep(last,x,z,yaw+offset,arm,p,near,radius,ground,hits) : null;
    const emergency = !p || !!move?.blocked;
    const final = move?.path.at(-1) ?? p ?? last?.eye ?? eye;
    if (emergency) {
      offset = wrap(Math.atan2(x-final.x,z-final.z)-yaw);
      rate = 0;
    }
    eye.set(final.x,final.y,final.z);
    target.x = x + lead*Math.sin(yaw+offset);
    target.z = z + lead*Math.cos(yaw+offset);
    const faded = fade(near,probes(car,ground),eye,hits,dt);
    const actualArm = Math.hypot(eye.x-x,eye.z-z);
    if (choice) for (const predicted of choice.path) predicted.y += choice.lift;
    state = {hits,faded,emergency,radius,limited:!!(lift || offset),forecast:LOOK,
      path:choice?.path ?? [],sweep:move?.path ?? [],offset,lift,
      ...(emergency && {reason:move?.blocked ?? 'no-clear-angle', correction:distance(eye,p ?? last?.eye ?? eye)})};
    last = {x,z,eye:point(eye.x,eye.y,eye.z),arm:actualArm,yaw,offset,lift,rate};
    return actualArm/arm;
  }
  return {resolve,reset,getState:() => state};
}
