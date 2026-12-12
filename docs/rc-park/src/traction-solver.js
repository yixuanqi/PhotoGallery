// R7.1, static supports only. SI units; world vectors and a row-major inverse
// inertia tensor. Axles point left (+X), wheel rotation propels the car toward
// +Z. omega is absolute spin, relativeOmega is shaft speed in the chassis.
// Positions and axes are frozen for this impulse stage. Suspension, rolling
// resistance, gyroscopic transport and body contacts are outside this solve.
const zero = [0,0,0];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k];
const cross = (a,b) => [
  a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]
];
const apply = (m,[x,y,z]) => [
  m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z
];

// Directional derivatives of kinetic energy with respect to the impulse
// coordinates [longitudinal, lateral, brake] at each wheel. The ground
// torque is split between rotor and body; motor and brake have no net torque.
function system({massKg,invInertia,wheels}) {
  const columns=[];
  for (const w of wheels) {
    const {axle,arm,radial,inertiaKgM2,loadN}=w;
    if (!(inertiaKgM2>0 && loadN>=0 && w.brakeNm>=0 && (loadN===0 || w.mu>=0))) {
      throw new RangeError('Invalid wheel inertia, brake or contact bound');
    }
    for (const d of [w.forward,w.right]) {
      const force=loadN ? d : zero;
      const spin=loadN ? dot(axle,cross(radial,d)) : 0;
      const torque=loadN ? add(cross(arm,d),mul(axle,-spin)) : zero;
      columns.push({force,torque,spin});
    }
    columns.push({force:zero,torque:mul(axle,-1),spin:1});
  }
  // Full Delassus matrix J M^-1 J^T. Off-diagonal blocks couple all four
  // contact patches through translation AND rotation of the same chassis.
  const A=columns.map((a,i)=>{
    const response=apply(invInertia,a.torque);
    const wheel=Math.floor(i/3);
    return columns.map((b,j)=>dot(a.force,b.force)/massKg + dot(response,b.torque)
      + (Math.floor(j/3)===wheel ? a.spin*b.spin/wheels[wheel].inertiaKgM2 : 0));
  });
  return {columns,A,massKg,invInertia,wheels};
}

// Minimise .5*j'Hj + s'j within a single Coulomb disk. On the boundary
// (H+lambda*I) j = -s. Bracket lambda by the two eigenvalues of H, then
// Newton-solve 1/|j| = 1/cap. H is generally not diagonal on a rock.
function disk(a,b,c,x,y,cap,out,i) {
  if (!cap) { out[i]=out[i+1]=0; return; }
  const det=a*c-b*b, u=b*y-c*x, v=b*x-a*y;
  if (u*u+v*v<=cap*cap*det*det) {
    out[i]=u/det; out[i+1]=v/det; return;
  }
  const diff=Math.sqrt((a-c)*(a-c)+4*b*b)*.5;
  const center=Math.sqrt(x*x+y*y)/cap-(a+c)*.5;
  let lo=Math.max(0,center-diff), hi=center+diff, k=lo;
  let jx,jy,n;
  for(let it=0;it<16;it++) {
    const d=det+k*(a+c+k);
    jx=(u-k*x)/d; jy=(v-k*y)/d;
    n=Math.sqrt(jx*jx+jy*jy);
    if(Math.abs(n-cap)<1e-12*cap) break;
    if(n>cap) lo=k; else hi=k;
    const slope=((c+k)*jx*jx-2*b*jx*jy+(a+k)*jy*jy)/d;
    const root=k+(n/cap-1)*n*n/slope;
    k=root>lo && root<hi ? root : .5*(lo+hi);
  }
  out[i]=jx*cap/n; out[i+1]=jy*cap/n;
}

// Exact three-coordinate block projection. Try locking the shaft first,
// eliminating its impulse from the disk solve by a Schur complement. When
// the required brake impulse is unavailable the corresponding bound is active.
function project(A,i,x,y,z,cap,limit,out) {
  const a=A[i][i], b=A[i][i+1], c=A[i+1][i+1];
  const d=A[i][i+2], e=A[i+1][i+2], f=A[i+2][i+2];
  let brake=0;
  if(limit) {
    disk(a-d*d/f,b-d*e/f,c-e*e/f,x-d*z/f,y-e*z/f,cap,out,i);
    brake=-(z+d*out[i]+e*out[i+1])/f;
    if(Math.abs(brake)<=limit) { out[i+2]=brake; return; }
    brake=Math.sign(brake)*limit;
  }
  out[i+2]=brake;
  disk(a,b,c,x+d*brake,y+e*brake,cap,out,i);
}

// Accelerated simultaneous block projections preserve left/right symmetry.
// A <= 4*blockdiag(A) by |sum(v_i)|² <= 4 sum(|v_i|²), hence the 1/4
// gradient step in the local mass metric, including for unloaded wheels.
function iterate({A,wheels},initial,dt,budget) {
  let current=new Float64Array(12), next=new Float64Array(12);
  const trial=new Float64Array(12), g=new Float64Array(12);
  let t=1;
  for(let n=1;n<=budget;n++) {
    for(let i=0;i<12;i++) {
      const row=A[i], start=i-i%3;
      let slope=initial[i];
      for(let j=0;j<12;j++) slope+=row[j]*trial[j];
      g[i]=.25*slope-row[start]*trial[start]-row[start+1]*trial[start+1]-row[start+2]*trial[start+2];
    }
    for(let j=0;j<4;j++) {
      const i=3*j,w=wheels[j];
      project(A,i,g[i],g[i+1],g[i+2],w.loadN ? w.loadN*w.mu*dt : 0,w.brakeNm*dt,next);
    }
    let restart=0,error=0;
    for(let i=0;i<12;i++) {
      const delta=next[i]-trial[i];
      restart-=delta*(next[i]-current[i]);
      error=Math.max(error,Math.abs(delta));
    }
    if(error<2e-13 || n===budget) return {j:next,iterations:n,projectedError:error};
    if(restart>0) t=1;
    const step=(1+Math.sqrt(1+4*t*t))*.5, gain=(t-1)/step;
    for(let i=0;i<12;i++) trial[i]=next[i]+gain*(next[i]-current[i]);
    t=step;
    const tmp=current; current=next; next=tmp;
  }
}

// Nearly redundant sticking constraints can leave a small residual on the
// brake when the joint solve reaches its iteration budget. Re-solve just the
// four coupled shaft impulses at fixed patch impulses. This block is strongly
// diagonally dominant for the test vehicle. No speed is overwritten.
function finishBrakes(A,wheels,free,j,dt) {
  for(let pass=0;pass<8;pass++) {
    let largest=0;
    for(let w=0;w<4;w++) {
      const limit=wheels[w].brakeNm*dt;
      if(!limit) continue;
      const i=w*3+2, row=A[i];
      let speed=free[i];
      for(let k=0;k<12;k++) speed+=row[k]*j[k];
      const next=Math.min(limit,Math.max(-limit,j[i]-speed/row[i]));
      largest=Math.max(largest,Math.abs(next-j[i]));
      j[i]=next;
    }
    if(largest<1e-16) break;
  }
}

function solve(model,start,dt,budget) {
  const {A,columns,massKg,invInertia,wheels}=model;
  const before=columns.map((v,i)=>dot(v.force,start.linear)+dot(v.torque,start.angular)
    +v.spin*start.wheels[Math.floor(i/3)].omega);
  // Motor impulses use the same equal-and-opposite column as shaft brakes.
  const free=before.map((x,i)=>{
    for(let k=0;k<4;k++) x+=A[i][k*3+2]*wheels[k].driveNm*dt;
    return x;
  });
  const {j,iterations,projectedError}=iterate(model,free,dt,budget);
  finishBrakes(A,wheels,free,j,dt);
  let impulse=zero,angularImpulse=zero;
  const results=wheels.map((w,k)=>{
    const i=3*k, a=columns[i], b=columns[i+1], c=columns[i+2];
    const jx=j[i],jy=j[i+1],brakeImpulseNms=j[i+2];
    const shaft=w.driveNm*dt+brakeImpulseNms;
    const p=add(mul(a.force,jx),mul(b.force,jy));
    const L=add(add(mul(a.torque,jx),mul(b.torque,jy)),mul(c.torque,shaft));
    impulse=add(impulse,p); angularImpulse=add(angularImpulse,L);
    const omega=start.wheels[k].omega+(shaft+a.spin*jx+b.spin*jy)/w.inertiaKgM2;
    return {omega,jx,jy,brakeImpulseNms,impulse:p,angularImpulse:L};
  });
  const linear=add(start.linear,mul(impulse,1/massKg));
  const angular=add(start.angular,apply(invInertia,angularImpulse));
  let energyErrorJ=.5*(dot(impulse,add(start.linear,linear))+dot(angularImpulse,add(start.angular,angular)));
  for(const [k,r] of results.entries()) {
    const w=wheels[k], i=k*3;
    const speed=v=>dot(v.force,linear)+dot(v.torque,angular)+v.spin*r.omega;
    r.relativeOmega=speed(columns[i+2]);
    r.slipX=w.loadN ? speed(columns[i]) : null;
    r.slipY=w.loadN ? speed(columns[i+1]) : null;
    r.mode=!w.loadN ? 'air' : Math.hypot(r.slipX,r.slipY)<1e-7 ? 'stick' : 'slide';
    const mid=(before[i+2]+r.relativeOmega)*.5, prev=start.wheels[k].omega;
    r.driveJ=w.driveNm*dt*mid;
    r.brakeJ=-r.brakeImpulseNms*mid;
    r.lossJ=w.loadN ? -.5*(r.jx*(before[i]+r.slipX)+r.jy*(before[i+1]+r.slipY)) : 0;
    energyErrorJ+=.5*w.inertiaKgM2*(r.omega-prev)*(r.omega+prev)-r.driveJ+r.brakeJ+r.lossJ;
  }
  if(!Number.isFinite(energyErrorJ)) throw new RangeError('Non-finite traction state');
  return {dt,linear,angular,impulse,angularImpulse,wheels:results,energyErrorJ,iterations,projectedError};
}

// A zero crossing inside the step can put the impulse on the wrong side of
// midpoint slip. Subdivide the frozen impulse stage, never the world clock.
// Cap refinement cost and keep any unresolved *signed* loss visible.
function advance(model,start,dt,depth,phases) {
  // Near-dependent lateral constraints can exhaust the split budget from
  // numerical drift alone. Refine their projection on long split sequences.
  const r=solve(model,start,dt,phases.length>=8 ? 192 : 96);
  if(depth<14 && phases.length<64 && r.wheels.some(w=>w.lossJ< -1e-11 || w.brakeJ< -1e-11)) {
    const first=advance(model,start,dt/2,depth+1,phases);
    return advance(model,first,dt/2,depth+1,phases);
  }
  phases.push(r);
  return r;
}

/**
 * Pure four-wheel solve after normal support. arm = patch - chassis COM,
 * radial = patch - wheel center. Both use actual world geometry. A lifted
 * wheel needs only its axle, omega, inertia, drive/brake and zero loadN.
 * Apply returned chassis impulse and angularImpulse exactly once at the COM.
 */
export function solveTraction(state) {
  const {dt,wheels,massKg}=state;
  if(!(dt>0 && massKg>0 && wheels.length===4)) throw new RangeError('Expected a positive step, mass and four wheels');
  const phases=[];
  const last=advance(system(state),state,dt,0,phases);
  if(phases.length===1) return last;
  function sum(rows,keys) {
    const result={...rows.at(-1)};
    for(const key of keys) result[key]=rows.reduce((a,b)=>a+b[key],0);
    for(const key of ['impulse','angularImpulse']) result[key]=rows.reduce((a,b)=>add(a,b[key]),zero);
    return result;
  }
  const total=sum(phases,['dt','energyErrorJ','iterations']);
  total.phases=phases;
  total.projectedError=Math.max(...phases.map(p=>p.projectedError));
  total.wheels=wheels.map((_,i)=>sum(phases.map(p=>p.wheels[i]),
    ['jx','jy','brakeImpulseNms','brakeJ','driveJ','lossJ']));
  return total;
}
