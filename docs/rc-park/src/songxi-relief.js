import { nearestTrails } from './songxi-trails.js';

const clamp = t => Math.max(0, Math.min(1, t));
function ramp(t) {
  const v = clamp(t);
  return v*v*(3 - 2*v);
}
function plateau(d, width, skirt) {
  return 1 - ramp((Math.abs(d)-width)/skirt);
}
// A short eased transition at each end of a long constant grade.
function incline(t) {
  const u = clamp(t);
  if (u < 0.1) return u*u/0.18;
  if (u > 0.9) return 1 - (1-u)**2/0.18;
  return (u - 0.05)/0.9;
}
const mix = (from,to,t) => from + (to - from)*t;
const bell = t => Math.exp(-t*t);

const profile = {
  AB: () => 0,
  BC: (d,l) => 0.9 * incline((d-7)/(l-8)),
  CH: (d,l) => mix(0.9,1.7,incline((d-1)/(l-2))),
  HG: (d,l) => mix(1.7,4.2,incline((d-3)/(l-5))),
  GF: (d,l) => mix(4.2,1.5,incline((d-2)/(l-3))),
  FE: (d,l) => mix(1.5,0.35,incline((d-2)/(l-8))),
  ED: (d,l) => mix(0.35,0.2,incline((d-4)/(l-5))),
  DA: (d,l) => 0.2 * (1-incline((d-11)/(l-14))),
  BD: (d,l) => 0.2 * incline((d-0.8)/4.2),
  DF: (d,l) => mix(0.2,1.5,incline((d-1)/(l-2))),
  rim: () => 0.2,
  camp: d => 0.2 * incline((d-3)/6),
  sand: (d,l) => mix(0.98,1.29,incline(d/l)),
  steps: (d,l) => mix(1.5,0.9,incline(d/l)),
  lumber: (d,l) => mix(1.49,1.7,incline(d/(l*0.39))),
  shortcut: (d,l) => mix(1.29,2.36,incline(d/l))
};

function highlands(x,z,near) {
  const north = ramp((8-z)/33);
  const hill = bell((x+6)/16) * bell((z+27)/14);
  const undulation = Math.cos(0.27*x + 0.09*z)*Math.sin(z*0.32) + 0.42*Math.cos(0.38*x+0.37*z);
  const west = ramp((-x-17)/12);
  const base = north*1.58 + west*(1-north)*0.85 + hill*2.46 +
    (0.20 + north*0.54 + west*0.12)*undulation + 0.14;
  let height = 0, weights = 0, blend = 0;
  for (const [name, edge] of Object.entries(near)) {
    const grade = profile[name];
    if (!grade) continue;
    const amount = plateau(edge.distance,1.35,3.4);
    const weight = amount * bell(edge.distance/0.97);
    blend = Math.max(blend,amount);
    weights += weight;
    height += grade(edge.travel,edge.length) * weight;
  }
  return weights > 0 ? mix(base, height/weights, blend) : base;
}

// The pit is subtracted from the grade itself. No intact plane crosses the bowl.
function bowl(x,z,near) {
  const radius = Math.hypot((x-4)/8, (z-12)/6);
  let y = mix(-0.6,0.2,ramp((radius - 0.31)/0.66));
  for (const key of ['pitWest','pitEast','pitNorth']) {
    const branch = near[key];
    if (!branch || branch.distance > 2.2) continue;
    const start = 1.75, end = key === 'pitNorth' ? 6.55 : branch.length - 0.7;
    const rampY = mix(-0.6,0.2,incline((branch.travel - start)/(end-start)));
    y = mix(y,rampY,plateau(branch.distance,0.85,1.28));
  }
  return y;
}

function tracks(x,z) {
  const rollers = 0.06 * plateau(z-16,0,0.69) + 0.10 * plateau(z-14.5,0,0.69)
    + 0.14 * plateau(z-13,0,0.69);
  const table = 0.24 * ramp((17-z)/1.4) * ramp((z-12.85)/2);
  return rollers * plateau(x+17,0.71,0.64) + table * plateau(x+14,0.75,0.66);
}

// The height field, trail paint and contact labels share the same diagonal
// features. No second collision layer is placed above these terrain crests.
export const forestSteps = [
  { z:-10.3, x:22.8, rise:.024, direction:1, kind:'root' },
  { z:-9.6, x:23.2, rise:.035, direction:-1, kind:'rock' },
  { z:-8.3, x:22.84, rise:.035, direction:-1, kind:'rock' },
  { z:-7.8, x:23.15, rise:.024, direction:1, kind:'root' },
  { z:-6.85, x:23, rise:.024, direction:-1, kind:'root' }
];
export const forestBand = Object.freeze({ halfLength:.39, halfWidth:.095, slope:.28 });
function forest(x,z) {
  let h = 0;
  for (const { z:cz, x:cx, rise, direction } of forestSteps) {
    h += rise * plateau(x-cx,0.13,0.27) * plateau(z-cz+(x-cx)*forestBand.slope*direction,0,0.15);
  }
  return h;
}

function stream(x,z,y) {
  const center = 29 + 2.6 * Math.sin((z-12)*0.23);
  const crossing = plateau(x-29,5.2,1.5) * plateau(z-14,3.8,1.5);
  const bank = plateau(x-center,1.38,1.9);
  const channel = 1 - plateau(z-12,1.04,2.8);
  const gutter = 0.24 * channel * bank;
  const cobbles = (0.012*Math.cos(14*x + z) + 0.009*Math.sin(x+18*z))
    * plateau(z-16,0.42,0.5) * plateau(x-29,2.6,1.2);
  return mix(y,0.35-gutter+cobbles,crossing);
}

export function sampleSongxi(x,z) {
  const near = nearestTrails(x,z);
  let y = highlands(x,z,near);
  if (x < -5 && z > 4) {
    y = mix(y,tracks(x,z),plateau(x+14,4.48,1.8)*plateau(z-14,7.45,2.55));
  }
  if (x >= -23 && x < -18.4 && z > 5 && z < 24) {
    // A curved optional lip and continuous sloping catcher next to the rollers.
    const rise = 0.21 * clamp((16-z)/0.6)**2;
    const lip = rise * clamp((z-13.8)/1.6) * plateau(x+20,0.78,0.56);
    y = mix(y,lip,plateau(x+20,1.05,0.55)*plateau(z-14.5,6.5,2.65));
  }
  y *= 1 - plateau(x+10,5.2,3.5) * plateau(z-24,3,2);
  if (x >= -7 && x <= 15 && z >= 2 && z <= 22) {
    const weight = plateau(x-4,9,2) * plateau(z-12,7.5,2.5);
    y = mix(y,bowl(x,z,near),weight);
  }
  if (x >= 22 && x <= 36 && z >= 8 && z <= 20) y = stream(x,z,y);
  if (x >= 22 && x <= 24 && z >= -11 && z <= -6) y += forest(x,z);
  if (x < -24 && x > -34 && z > -23 && z < -18) {
    y = mix(y,1.7+0.1*plateau(x+29,3,0.82)*plateau(z+20.5,0.65,0.42),
      plateau(x+29,3.8,1.15)*plateau(z+20.5,1.1,0.95));
  }
  return y;
}

// Values match the existing off-road maps. These remain simulator presets.
const dune = { id: 'sand', label: '松沙坡肩', tireFrictionSlip: 0.43, rollingResistanceN: 0.74 };
const sand = { id: 'sand', label: '压实砂', tireFrictionSlip: 0.68, rollingResistanceN: 0.45 };
const mud = { id: 'mud', label: '泥径轮道', tireFrictionSlip: 0.62, rollingResistanceN: 1.05 };
const shoulder = { id: 'mud', label: '湿泥坡肩', tireFrictionSlip: 0.46, rollingResistanceN: 1.20 };
// Existing presets only. Loose stones use hard ground, while the inlaid
// woodland features retain their muddy coating and tire-specific grip.
export const rockSurface = Object.freeze({ id:'rock', label:'碎石', gripId:'hardstand',
  tireFrictionSlip:1.55, rollingResistanceN:0 });
const forestSurfaces = {
  root: { ...mud, id:'root', gripId:'mud', label:'湿泥树根' },
  rock: { ...mud, id:'rock', gripId:'mud', label:'湿泥石阶' }
};

export function songxiSurfaceAt(x,z) {
  if (((x+32)/11.5)**2 + ((z-4)/10)**2 < 1) {
    const { BC, CH } = nearestTrails(x,z);
    return Math.min(BC?.distance ?? 5, CH?.distance ?? 5) < 0.82 ? sand : dune;
  }
  if (((x-29)/5.3)**2 + ((z-16)/2.5)**2 < 1) return Math.abs(z-16) < 0.7 ? mud : shoulder;
  if (((x-23)/2.4)**2 + ((z+8.5)/4)**2 < 1) {
    for (const step of forestSteps) {
      const dx = x-step.x;
      // A 19 cm band follows the raised part. The taper blends back into mud.
      if (Math.abs(dx) <= forestBand.halfLength &&
          Math.abs(z-step.z+dx*forestBand.slope*step.direction) <= forestBand.halfWidth) {
        return forestSurfaces[step.kind];
      }
    }
    return mud;
  }
  return null;
}
