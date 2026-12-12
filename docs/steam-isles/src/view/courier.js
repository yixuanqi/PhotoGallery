// Derived from docs/doudou-tank/src/tank.js at 5f855a5 (treadPath,
// makeRunningGear, hull bevels and ground origin) and paint.js (seeded patina).
// Geometry, deck, bearings, mail fittings and resonance head rebuilt here.
// This adaptation is self-contained. +X points toward the lamps, Y=0 is ground.
import {
  PI, TAU, sides, brass, gold, ivory, ink, iron, bronze, jade, sea, deep,
  scarlet, ember, glow, mold
} from './foundry.js';

function treadPath() {
  const path = [];
  let length = 0;
  function point(x,y) {
    if (path.length) {
      const prev = path[path.length - 1];
      length += Math.hypot(x-prev.x,y-prev.y);
      prev.angle = Math.atan2(y-prev.y,x-prev.x);
    }
    path.push({ x, y, at:length });
  }
  function arc(x,y,r,start,end) {
    for(let i=0;i<=14;i++) {
      const a = start + (end-start)*i/14;
      point(x+Math.cos(a)*r, y+Math.sin(a)*r);
    }
  }
  arc(-40,13.8,8.25,PI/2,1.35*PI);
  point(-28,1.45);
  point(28,1.45);
  arc(40,13.8,8.25,-.35*PI,PI/2);
  point(0,21);
  point(path[0].x,path[0].y);
  return { path, length };
}

const wheels = [[-40,13.8,7],[-27,8.65,6.4],[-13.5,8.65,6.4],[0,8.65,6.4],
                [13.5,8.65,6.4],[27,8.65,6.4],[40,13.8,7]];

function runningGear({root,body,paint}) {
  const links = 40;
  function batch(name,count,recipe) {
    const mesh = new THREE.InstancedMesh(mold(name,recipe),paint,count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    body.add(mesh);
    return mesh;
  }
  const shoes = batch('tread',links*2,b=>{
    b.box(ink,0,0,0,5.1,1.8,14.6);
    b.box(iron,0,-.95,0,3,1,13.4);
    for (const s of sides) b.box(brass,0,-.2,s*7,2.7,1.75,1.1);
  });
  const hubs = batch('hub',wheels.length*2,b=>{
    b.box(gold,0,0,0,6.7,1.3,14.1);
    b.drum(ink,0,0,0,1.8,14.35,1.8,6,'z');
  });
  const p = new THREE.Object3D();
  function place(mesh,i,x,y,z,angle) {
    p.position.set(x,y,z);
    p.rotation.z = angle;
    p.updateMatrix();
    mesh.setMatrixAt(i,p.matrix);
  }

  const {path,length} = treadPath();
  const spacing = length/links;
  let previousTime,previousYaw,distance=0,turn=0;
  return (time,speed)=>{
    const yaw = root.rotation.y;
    const dt = previousTime == null ? 0 : Math.min(.1,Math.max(0,time-previousTime));
    previousTime = time;
    if (speed===0 && previousYaw===yaw) return;
    if (previousYaw!=null) turn += Math.atan2(Math.sin(yaw-previousYaw),Math.cos(yaw-previousYaw));
    previousYaw = yaw;
    distance += speed*dt*100;
    for (let side=0;side<2;side++) {
      const z = sides[side]*25.6;
      const travel = distance+turn*z;
      // Sample the closed curve by arc length to keep link spacing constant.
      const offset = ((-travel % spacing)+spacing)%spacing;
      let segment = 0;
      for(let i=0;i<links;i++) {
        const at = Math.min(length,offset+i*spacing);
        while (path[segment+1].at < at) segment++;
        const a = path[segment], b = path[segment+1];
        const t = (at-a.at)/(b.at-a.at);
        // The block straddling the slope break must not cut into the floor.
        const sin = Math.abs(Math.sin(a.angle)), cos = Math.abs(Math.cos(a.angle));
        const floor = Math.max(2.55*sin+.9*cos, 1.5*sin+1.45*cos);
        place(shoes,side*links+i,a.x+t*(b.x-a.x),Math.max(floor,a.y+t*(b.y-a.y)),z,a.angle);
      }
      for (let i=0;i<wheels.length;i++) {
        const [x,y,r] = wheels[i];
        place(hubs,side*wheels.length+i,x,y,z,-travel/r);
      }
    }
    shoes.instanceMatrix.needsUpdate = hubs.instanceMatrix.needsUpdate = true;
  };
}

function chassis(b) {
  b.box(ink,0,13,0,82,12,41);
  for (const s of sides) {
    const z = s*25.6;
    b.box(iron,0,14,z,80,10,10);
    for(const [x,y,r] of wheels) {
      b.drum(ink,x,y,z,r,12.8,r,16,'z');
      b.drum(brass,x,y,z+s*6.4,r*.81,.8,r*.81,16,'z');
      b.drum(bronze,x,y,z+s*6.75,r*.6,.4,r*.6,14,'z');
    }
  }
}

function bodywork(b) {
  const deck = [[-44,-16],[-38,-22],[32,-22],[46,-14],[46,14],[32,22],[-38,22],[-44,16]];
  b.plate(deep,deck,15,8,1.9);
  b.plate(brass,deck,23.6,1.5,1.1);
  b.plate(jade,deck,25.3,4.2,1.5);
  b.box(deep,46.8,22,0,1.2,8,18);
  for(let i=-3;i<=3;i++) b.box(brass,47.6,22,2.3*i,.9,6.6,.9);
  b.box(bronze,46.9,16,0,3,2.1,34);
  b.box(gold,48.4,16.4,0,.5,.8,32);
  b.box(ivory,34.5,31.13,0,9,.5,28);
  b.box(jade,34.5,31.45,0,2,.25,28);
  for(const s of sides) {
    const ledge = [[-41,20],[33,20],[43,23],[43,30],[39,33],[-39,33],[-44,28]]
      .map(([x,z])=>[x,s*z]);
    b.plate(brass,ledge,24,1.9,.8);
    b.plate(jade,ledge,26.2,2.2,.8);
    for (const x of [-25,25]) {
      b.box(ivory,x,29.3,26.5*s,8,.5,13);
      b.box(brass,x,29.6,26.5*s,1.2,.2,13);
    }
    b.box(deep,1,29.2,s*27,32,.9,9);
    for(let x=-11;x<15;x+=4) b.box(sea,x,29.9,s*27,1.9,1,8,[0,0,.3]);

    // Brass running lights on the shoulders, flanked by carriage markers.
    b.drum(bronze,42.6,27.6,s*23.6,5.4,6,5.4,16,'x');
    b.ring(gold,45.6,27.6,s*23.6,4.3,1.1,'x',16);
    b.box(ember,-44,25,s*23,1,3,6);
    for(const x of [-38,-18,17,37]) b.drum(gold,x,29.47,s*31,1,1,1,6);

    // Leather postal satchel, double straps, a folded envelope and a wax seal.
    b.box(0x743827,-29,31,s*27,21,10,10,[0,0,.06]);
    b.box(0xbe6435,-29,35,s*27.8,21.5,5.5,10.3,[0,0,.06]);
    b.box(ivory,-29,38.1,s*27.6,10,.45,7,[0,.17*s,0]);
    for(const k of sides) {
      b.rail(0xcc8455,[-29,38.55,s*27.7],[-29+k*4.6,38.55,s*24.7],.32);
      b.box(bronze,-29+k*7,34,s*27,2,9.4,12.6);
      b.box(gold,-29+k*7,33,s*33.5,3.2,3,1);
    }
    b.drum(scarlet,-29,38.7,s*27.7,1.7,.55,1.7,10);
    // Curved copper feed lines above the front suspension.
    b.rail(brass,[12,32,18*s],[33,32,18*s],1.3);
    b.rail(brass,[33,32,18*s],[40,27,14*s],1.4);
    for(const x of [16,30]) b.drum(gold,x,32,18*s,1.8,2,1.8,10,'x');
  }
  // Cylinder rack, steam stack and brass shroud at the stern.
  b.drum(0xaf4734,-39,33.8,0,5.7,27,5.7,12,'z');
  for(const s of sides) b.drum(gold,-39,33.8,s*10,6,2.4,6,12,'z');
  b.drum(bronze,-31,37,-14,3.6,14);
  b.drum(brass,-31,44,-14,3.9,4,5);
  b.drum(gold,-31,46,-14,5.2,1.6);
  b.drum(ink,-31,47,-14,3.9,.5);
  b.drum(brass,-42,30,25,2.1,4);
  b.drum(bronze,-28,31.5,0,5.1,2);
  b.drum(ivory,-28,32.8,0,4.2,1);
  b.box(ink,-28,33.4,0,6,.6,.7,[0,.83,0]);
  b.drum(ink,0,31.2,0,22,1.7,22,28);
  b.drum(brass,0,32.7,0,21,1.8,21,28);
  b.teeth(gold,0,32.5,0,21.2,2.6,1.9,2.7,24);
}

function resonator(b) {
  b.drum(deep,0,35,0,19.5,3.2,20,26);
  b.drum(ivory,0,37.6,0,20.2,2.4,19.8,26);
  b.drum(jade,0,41.6,0,20,6,16.1,24);
  b.ring(gold,0,44.3,0,16,1.2);
  b.drum(deep,0,45,0,14,1.6,14,24);
  b.teeth(gold,0,46,0,12.2,3.8,1,1,12);
  for(const s of sides) {
    b.drum(ink,2,40,s*18,5,3,5,14,'z');
    b.drum(brass,2,40,s*20,4.2,2.5,4.2,14,'z');
    b.drum(gold,2,40,s*21.3,2.2,1,2.2,8,'z');
  }
  b.bulb(bronze,15,43,0,8,8,9);
}

function forks(b) {
  // A suspended crystal between two articulated tuning forks.
  b.drum(bronze,19,42,0,8.7,5,7.6,14,'x');
  b.drum(gold,22,42,0,8.2,3,8.2,14,'x');
  b.ring(brass,27,42,0,9.1,1.5,'x',16);
  b.ring(gold,39,42,0,8.5,1.3,'x',16);
  for(const s of sides) {
    b.rail(jade,[19,42,6*s],[26,42,9*s],3.3,2.6);
    b.rail(gold,[26,42,9*s],[45,42,8*s],1.8,1);
    b.rail(ivory,[24,44,8*s],[36,44,8.5*s],1);
  }
}

function crystal(b) {
  b.drum(0x0aaaca,28,42,0,1.2,10,6.8,6,'x');
  b.drum(glow,37.5,42,0,6.8,9,6,6,'x');
  b.drum(0xaffff5,47,42,0,6,10,0,6,'x');
  b.rail(ivory,[31,47,1],[43,47,1],1.3,.4);
}

function pennant(b) {
  b.drum(brass,0,16,0,.72,33);
  b.bulb(gold,0,33,0,1.6);
  for(const s of sides) {
    b.box(scarlet,-6,27+2*s,0,12.5,5,1,[0,0,-s*.08]);
    b.box(scarlet,-14,27+4*s,0,7,3.8,1,[0,0,-s*.25]);
  }
  b.box(ivory,-5,27,0,4.2,4.2,1.4,[0,0,PI/4]);
}

function phantom({body,part}) {
  part('echo',body,b=>{
    b.box(0x23dce9,0,20,0,88,20,41);
    for(const s of sides) {
      b.box(0x00bcee,0,14,s*25,94,25,15);
      b.box(0xb4faff,0,28,s*25,85,3,13);
      for(let j=-3;j<=3;j++) b.drum(glow,j*12,13,s*32,5,2,5,10,'z');
    }
    b.drum(glow,0,36,0,21,14,16);
    b.drum(0xc1ffff,0,47,0,11,9,7);
  });
  const pointer = part('echo-head',body,b=>b.drum(glow,32,42,0,7,40,2,8,'x'));
  const ripple = part('echo-ripple',body,b=>b.ring(glow,0,0,0,44,.9));
  return (t,speed,aim)=>{
    pointer.rotation.y=aim;
    ripple.position.y=1+((t*28)%36);
    ripple.scale.setScalar(1-ripple.position.y*.005);
  };
}

export function courier(actor,echo=false) {
  if (echo) return phantom(actor);
  const {body,part} = actor;
  part('axles',body,chassis);
  const track = runningGear(actor);
  const coach = part('coach',body,bodywork);
  part('lamps',coach,b=>{
    for (const s of sides) b.bulb(0xffebac,46,27.6,s*23.6,2.8,3.8,3.8);
  },true);
  const crown = part('resonator',coach,resonator);
  const joint = new THREE.Group();
  joint.position.set(10,42,0);
  crown.add(joint);
  const fork = part('forks',joint,forks);
  fork.position.set(-10,-42,0);
  const gem = part('quartz',fork,crystal,true);
  const flag = part('pennant',coach,pennant);
  flag.position.set(-42,31,25);
  const bell = part('stay',crown,b=>{
    b.drum(brass,0,46.5,0,10,2);
    b.drum(sea,0,50,0,9.4,6,7.8);
    b.drum(ivory,0,53,0,8,1.6);
    b.bulb(jade,0,53,0,8,5.4,8);
    b.ring(gold,0,53,0,8,.75);
    b.bulb(gold,0,59,0,1.8);
    for (let i=0;i<4;i++) {
      const a = i*PI/2;
      b.rail(gold,[0,58,0],[Math.sin(a)*7,55,Math.cos(a)*7],.9);
    }
  });
  const reels = part('replay',crown,b=>{
    for (const s of sides) {
      b.drum(0x15cec0,0,50,s*6.8,5.3,8);
      for(const y of [47,54]) b.drum(gold,0,y,s*6.8,6,1.5);
      b.drum(ink,0,55,s*6.8,3.5,1.1);
      b.box(ivory,0,56,s*6.8,6,1,1);
    }
  });
  return (t,speed,aim,mode)=>{
    track(t,speed);
    const motion = Math.min(1,Math.abs(speed)*.5);
    coach.position.y = Math.sin(t*13)*(.08+.34*motion);
    crown.rotation.y = aim;
    // Lift the crystal over the cargo and stack when it sweeps across the
    // stern. Only the cosmetic joint moves. The input angle stays untouched.
    const aft = -Math.cos(aim);
    const stack = .91*aft+.412*Math.sin(aim);
    joint.rotation.z = .45*THREE.MathUtils.smoothstep(aft,0,.65)
      + .33*THREE.MathUtils.smoothstep(stack,.45,.75);
    gem.position.x = Math.sin(t*4)*1.3;
    flag.rotation.z = (.028+.055*motion)*Math.sin(t*12)+motion*.17;
    flag.rotation.x = Math.cos(t*10)*.05;
    reels.visible = mode==='replay';
    reels.rotation.y = t*2.6;
    bell.visible = !reels.visible;
  };
}
