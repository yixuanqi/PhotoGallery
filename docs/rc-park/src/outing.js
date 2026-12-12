// World X points east, world -Z north. Store only observed, level parking poses.
const saveKey = 'rc-songxi-stops-v1';
// On the level west shoulder, the right track runs over the 22 mm outcrop.
// The driver controls the approach all the way from rest.
export const ROCK_START = Object.freeze({ x:-32.41912, z:7.29256, yaw:0 });
export const zoneNotes = {
  A: '左侧三浪坡，右侧采石坑。按 X 随行，V 自由环绕。',
  B: '从西往东是弧坡、三浪、桌坡和平道。先慢行看清落点。',
  C: '黄沙弯内侧抓地弱，外圈通往旧料台。',
  D: '西缓坡和东南坡都能出坑，北坡较陡。',
  E: '对准桥面或绕下溪床，湿泥上提前收油。',
  F: '低速斜过石阶，观察前后轮的落点。',
  G: '旗杆旁能看到来路，长下坡注意控速。',
  H: '从料台绕上山脊，也可以沿砂道返回。'
};
export function createOuting(storage, zones, height, start) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(saveKey) || 'null'); } catch { /* Optional local record. */ }
  const list = Object.values(zones);
  const visited = new Set(['A', ...list.filter(v => Array.isArray(saved?.visited) && saved.visited.includes(v.id)).map(v => v.id)]);
  function position({x,z,yaw}) {
    return { x,z,yaw,y:height(x,z)+0.082 };
  }
  // Reject a saved position if a newly solid roadside stone could be under the truck.
  // Cover every yaw with the 0.49 x 0.34 m vehicle's half-diagonal and the largest rock rim.
  let rocks = [];
  function clearOfRocks(x,z) {
    return !rocks.some(r=>(r.x-x)**2+(r.z-z)**2 < (.30+1.16*r.radius)**2);
  }
  function legal(p) {
    return p && [p.x,p.z,p.yaw].every(Number.isFinite) && Math.abs(p.x)<47.5 && Math.abs(p.z)<35.5 &&
      Math.abs(p.yaw)<=181 && level(p.x,p.z) && clearOfRocks(p.x,p.z);
  }
  function level(x,z) {
    const mid = height(x,z);
    return [[.3,0],[-.3,0],[0,.3],[0,-.3]].every(([dx,dz])=>Math.abs(height(x+dx,z+dz)-mid)<.018);
  }
  const camp = position(start);
  let last = legal(saved?.last) ? position(saved.last) : camp;
  let favorite = legal(saved?.favorite) ? position(saved.favorite) : null;
  let previousSetup = saved?.previousSetup || null;
  let station = saved?.station;
  // Before the walking camera was introduced even the untouched default B was saved.
  // Keep old manual orbit selections and migrate the ambiguous fixed default to walk.
  const cameraIds = ['walk','A','B','orbit'];
  let looking = cameraIds.includes(saved?.looking) && (saved?.cameraVersion === 2 || saved?.looking === 'orbit')
    ? saved.looking : 'walk';
  let area = zones.A;
  let stable = 0;
  let ready = false;
  let snapshot;
  function save() {
    try { storage?.setItem(saveKey, JSON.stringify({ last, favorite, visited:[...visited], previousSetup, looking, station, cameraVersion:2 })); }
    catch { /* State remains usable without persistence. */ }
  }
  function observe(pose, up) {
    snapshot = pose;
    let closest = Infinity;
    for (const zone of list) {
      const d = Math.hypot(zone.x-pose.x,zone.z-pose.z);
      if (d < closest) { closest=d; area=zone; }
    }
    if (((pose.x-4)/10.5)**2+((pose.z-12)/7.5)**2 < 1) area=zones.D;
    if (pose.x >= -21 && pose.x <= -10 && pose.z >= 7 && pose.z <= 21) area=zones.B;
    if ((closest < 4 || area===zones.B && pose.x < -16 && pose.z > 7 && pose.z < 21) && !visited.has(area.id)) {
      visited.add(area.id);
      save();
    }
    const candidate = {x:pose.x,z:pose.z,yaw:pose.heading};
    const clearance = pose.y-height(pose.x,pose.z);
    const stopped = up>.985 && pose.planarSpeed<.055 && Math.abs(pose.yawRate)<.1 &&
      clearance>.035 && clearance<.12 && legal(candidate);
    stable = stopped ? stable+1 : 0;
    ready = stable>=16;
    if (stable===16 && (Math.hypot(pose.x-last.x,pose.z-last.z)>.05 || Math.abs(pose.heading-last.yaw)>2)) {
      last=position(candidate);
      save();
    }
  }
  return {
    observe,
    setRocks(list) {
      rocks = list;
      if (!legal(last)) last=camp;
      if (favorite && !legal(favorite)) favorite=null;
      save();
    },
    setCamera(id,position) {
      if (!cameraIds.includes(id)) return;
      looking = id;
      station = position;
      save();
    },
    depart(setup,camera,position) {
      previousSetup=setup;
      looking=camera;
      station=position;
      save();
    },
    select(key) {
      if (key==='camp') last=camp;
      if (key==='rock' && legal(ROCK_START)) last=position(ROCK_START);
      if (key==='favorite' && favorite) last=favorite;
      if (key==='camp' || key==='favorite' || key==='rock') station=null;
      stable=0;
      ready=false;
      save();
      return {...last};
    },
    mark() {
      if (!ready) return false;
      favorite={...last};
      save();
      return true;
    },
    get ready() { return ready; },
    get area() { return area; },
    get setup() { return previousSetup; },
    get camera() { return looking; },
    get station() { return station; },
    state() {
      return { area:area.id, visited:[...visited], parked:ready, last:{...last}, favorite:favorite && {...favorite},
        pose:snapshot ? {x:snapshot.x,z:snapshot.z,yaw:snapshot.heading} : {...last} };
    }
  };
}
