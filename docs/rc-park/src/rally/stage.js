import { SONGXI, SONGXI_PATHS, songxiHeightAt } from '../songxi-terrain.js';

// [station, side, hairpin, required = hairpin]. A compulsory bend need not
// be a U-turn. Straight chevrons and hairpin boards use the same judge.
// +1 points right as seen on approach.
const turns = [
  [2.74, -1], [5, 1], [18.81, -1], [28.99, -1, false, true],
  [48.56, 1, true], [61.81, -1, true], [72.76, 1, false, true],
  [82.91, 1], [95.61, -1], [102.21, 1, true], [113.65, 1, false, true]
];

// Horizontal metres from A. The road junction B differs from the jump zone B.
const pathKeys = ['AB', 'BC', 'CH', 'HG'];
const stations = [
  ['START', 'grid',   0, '营地发车'],
  ['CP01',  'pass',  10, '营地直道'],
  ['CP02',  'pass',  21, '左转出口'],
  ['CP03',  'split', 36, '黄沙入口'],
  ['CP04',  'pass',  46, '回头弯前'],
  ['CP05',  'pass',  53, '回头弯后'],
  ['CP06',  'pass',  66, '第二折返'],
  ['CP07',  'pass',  77, '旧料台前'],
  ['CP08',  'split', 86, '旧料台出口'],
  ['CP09',  'pass',  98, '山脊折返'],
  ['CP10',  'pass', 108, '上坡直道'],
  ['FIN', 'finish', 120, '山脊冲线']
];

const road = [];
for (const key of pathKeys) {
  for (const [x, z] of SONGXI_PATHS[key]) {
    const p = road.at(-1);
    if (p && x === p.x && z === p.z) continue;
    road.push({ x, z, s: p ? p.s + Math.hypot(x - p.x, z - p.z) : 0 });
  }
}

// Input stations use survey metres, including the launch lane and runoff.
// All consumers of the resulting stage use local metres with zero at its start.
export function createStage({id, rev='1', name, badge, labels, road, stations,
  turns=[], spawn, approachM=0, runoff}) {
  if (stations.length<2 || stations.length>12) throw new RangeError('Expected 2–12 gate flags');
  const origin=stations[0][2], finish=stations.at(-1)[2], length=finish-origin;
  const flyingStart=stations[0][1]==='entry';
  if ((!flyingStart && stations[0][1]!=='grid') || stations.at(-1)[1]!=='finish' ||
      stations.slice(1,-1).some(([,kind])=>kind!=='pass' && kind!=='split') ||
      new Set(stations.map(g=>g[0])).size!==stations.length ||
      labels.length!==1+stations.filter(g=>g[1]==='split').length ||
      stations.some((g,i)=>!Number.isFinite(g[2]) || (i>0 && g[2]<=stations[i-1][2])))
    throw new RangeError('Invalid timing gates or segment labels');
  if (road.length<2 || road.some(({x,z,s},i)=>![x,z,s].every(Number.isFinite) ||
      (i>0 && (s<=road[i-1].s || (x===road[i-1].x && z===road[i-1].z)))))
    throw new RangeError('Invalid road segment');
  const end=road.at(-1).s;
  runoff ??= end-finish;
  if (!(Number.isFinite(approachM) && (flyingStart ? approachM>0 : approachM===0) &&
      origin-approachM>=road[0].s && runoff>0 && finish+runoff<=end))
    throw new RangeError('Invalid approach or insufficient finish runoff');
  const localTurns=turns.map(([s,...rest])=>[s-origin,...rest]);
  const required=localTurns.filter(([,,hairpin,mandatory=hairpin])=>mandatory);
  const spans=new Set();
  for (const [s] of required) {
    const i=stations.findIndex((g,j)=>j && stations[j-1][2]-origin<s && s<g[2]-origin);
    if (i<0 || spans.has(i)) throw new RangeError('Expected at most one marked apex per interval');
    spans.add(i);
  }
  function point(localS) {
    const s=Math.max(road[0].s,Math.min(end,origin+localS));
    if (s===road[0].s) return {x:road[0].x,z:road[0].z,s:s-origin};
    const i=road.findIndex(p=>p.s>=s);
    const a=road[i-1], b=road[i], t=(s-a.s)/(b.s-a.s);
    return {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),s:s-origin};
  }
  function at(station) {
    const {x,z,s}=point(Math.max(-approachM,Math.min(length+runoff,station)));
    const a=point(s-.45), b=point(s+.45);
    const d=Math.hypot(b.x-a.x,b.z-a.z);
    if (!d) throw new RangeError('Undefined course tangent');
    return {x,y:songxiHeightAt(x,z),z,s,dx:(b.x-a.x)/d,dz:(b.z-a.z)/d};
  }
  const gates=stations.map(([id,kind,s,name])=>{
    const center=at(s-origin), halfWidth=.8;
    const edges=[-halfWidth,halfWidth].map(offset=>{
      const x=center.x-offset*center.dz, z=center.z+offset*center.dx;
      return {x,y:songxiHeightAt(x,z),z};
    });
    return {id,kind,name,...center,halfWidth,edges};
  });
  function strip(first,last) {
    const inside=road.filter(p=>p.s>origin+first && p.s<origin+last)
      .map(({x,z,s})=>({x,z,s:s-origin}));
    return [point(first),...inside,point(last)];
  }
  const grid=at(-approachM);
  return {
    id,rev,title:'松溪 · '+name,name,badge,labels,
    mode:flyingStart?'sector':'full',flyingStart,practice:false,
    spawn:spawn ?? {x:grid.x,y:grid.y+.082,z:grid.z,yaw:Math.atan2(grid.dx,grid.dz)*180/Math.PI},
    length,origin,approachM,runoff,at,gates,turns:localTurns,
    path:strip(0,length),road:strip(-approachM,length+runoff),
    hairpins:required.map(([s,side])=>({...at(s),side}))
  };
}

export const SS01=createStage({
  id:'songxi-ss01',name:'风旗上山',badge:'SS 01',labels:['营地','黄沙','山脊'],
  road,stations,turns,spawn:{...SONGXI.spawn}
});

const sandGates=stations.slice(3,9);
export const SAND=createStage({
  id:'songxi-sand',name:'黄沙折返',badge:'S2',labels:['黄沙'],approachM:6,runoff:6,road,
  stations:sandGates.map(([id,,s,name],i)=>[id,i===0?'entry':i===sandGates.length-1?'finish':'pass',s,name]),
  turns:turns.filter(([s])=>s>sandGates[0][2] && s<sandGates.at(-1)[2])
});

export const JUMP={
  id:'songxi-jump',rev:'1',mode:'jump',practice:true,flyingStart:false,
  name:'三浪飞坡',title:'松溪 · 三浪飞坡',badge:'FREE',labels:[],
  spawn:{x:-20,y:songxiHeightAt(-20,21)+.082,z:21,yaw:180},
  length:0,origin:0,approachM:0,runoff:0,gates:[],turns:[],hairpins:[]
};

export function selectStage(query) {
  if (query.get('stunt')==='jump') return JUMP;
  return query.get('sector')==='sand' ? SAND : SS01;
}
