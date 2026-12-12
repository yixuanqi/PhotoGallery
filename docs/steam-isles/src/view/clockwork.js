import { PI, TAU, sides, brass, gold, ivory, ink, iron, bronze, scarlet, ember } from './foundry.js';

function crab({body,part}) {
  const shell = part('crab',body,b=>{
    b.bulb(ink,0,23,0,29,16,33);
    b.bulb(0xad2821,-5,29,0,29,17,34);
    b.bulb(0xf15123,-5,33,0,27,17,33);
    b.drum(bronze,-8,49,0,10,3);
    b.drum(gold,-8,51,0,8,2);
    for(const s of sides) {
      b.bulb(ember,-4,31,s*26,19,13,11);
      b.rail(gold,[2,42,22*s],[16,32,21*s],2.5);
      b.rail(ink,[15,28,11*s],[26,40,13*s],3.5);
      b.bulb(ink,25,40,13*s,8.5);
      b.ring(gold,30,40,13*s,6,1.2,'x',14);
      b.rail(iron,[8,21,23*s],[26,20,39*s],6);
      b.rail(brass,[20,21,35*s],[30,22,43*s],7,5);
    }
  });
  const key = part('crab-key',shell,b=>{
    b.drum(bronze,0,6,0,2.6,12,2.6,10);
    for(const s of sides) b.ring(gold,0,14,s*6,6,2.3,'x',14);
  });
  key.position.set(-8,52,0);
  part('crab-eyes',shell,b=>{
    for(const s of sides) b.bulb(0xffe559,31,40,13*s,3.6,5,5);
  },true);
  const limbs = sides.map(s=>{
    const legs = part('legs'+s,body,b=>{
      for(let i=-1;i<=1;i++) {
        const a = [14*i-4,22,23*s], knee = [21*i-8,30,44*s], foot = [27*i-11,2,54*s];
        b.rail(iron,a,knee,5,4);
        b.rail(scarlet,knee,foot,6,2.2);
        b.bulb(brass,...knee,5.4);
        b.bulb(ink,...foot,4,2,4);
      }
    });
    const claw = part('claw'+s,shell,b=>{
      b.bulb(scarlet,4,1,0,13,13,16);
      b.bulb(ember,4,5,s*2,11,11,14);
      b.drum(brass,4,16,s*2,5,2,5,8);
      b.rail(scarlet,[8,1,8*s],[22,4,9*s],10,7);
      b.rail(ember,[22,4,9*s],[32,4,-5*s],7,1.2);
      b.rail(scarlet,[9,0,-6*s],[22,2,-9*s],7,2);
    });
    claw.position.set(27,23,s*43);
    return {s,legs,claw};
  });
  return (t,speed,aim,mode,phase)=>{
    const warn = phase==='warn', stun=phase==='stun';
    shell.position.y = stun ? -9 : Math.sin(t*7)*1.35;
    key.rotation.y = t*(warn?9:1.5);
    for(const {s,legs,claw} of limbs) {
      legs.position.x = stun?0:s*Math.sin(t*13)*Math.min(3,Math.abs(speed)*2);
      claw.rotation.z = stun?-.34:warn?.72:.12*Math.sin(t*6+s);
      claw.rotation.y = s*(warn?.5:.18+.09*Math.sin(t*4));
    }
  };
}

function moth({body,part}) {
  const violet = 0x6d43bb, lilac = 0xc197ff;
  const shell = part('moth',body,b=>{
    b.bulb(ink,-4,0,0,29,10,10);
    b.bulb(violet,2,3,0,17,11,12);
    b.bulb(ink,19,1,0,12,12,12);
    for(let i=0;i<3;i++) b.ring(gold,-12-i*6,0,0,10-i*1.6,1.25,'x',12);
    for(const s of sides) {
      b.rail(gold,[21,7,s*5],[32,15,s*15],1);
      b.rail(brass,[32,15,s*15],[39,14,s*21],1.3,2.2);
      b.bulb(ink,22,6,s*8,6);
    }
    b.ring(gold,1,13,0,6.7,1.4);
  });
  part('moth-eyes',shell,b=>{
    b.bulb(0xff76e3,1,13,0,5.9);
    for(const s of sides) {
      b.bulb(lilac,39,14,s*21,2.8);
      b.bulb(0xffade0,25,8,s*9,4.6);
    }
  },true);
  const wings = sides.map(s=>{
    const wing = part('wing'+s,shell,b=>{
      function vane(c,y,points) {
        b.plate(c,points.map(([x,z])=>[x,s*z]),y,2.2,.8);
      }
      vane(0x342052,-2,[[-3,5],[13,8],[29,27],[36,60],[19,57],[-4,45],[-14,24]]);
      vane(violet,0,[[-2,9],[11,11],[25,29],[31,54],[17,52],[-4,40],[-10,24]]);
      vane(0x351d56,-3,[[-13,12],[-3,41],[-19,51],[-37,48],[-49,33],[-31,34]]);
      vane(0x9554cc,-.8,[[-14,17],[-7,39],[-21,46],[-33,43],[-40,37],[-28,37]]);
      b.rail(gold,[10,2,s*8],[28,2,s*32],1.7);
      b.rail(gold,[28,2,s*32],[35,2,s*59],1.3);
      for(const [x,z,r] of [[14,36,10],[-20,36,6]]) {
        b.drum(lilac,x,2,s*z,r,2,r,10);
        b.drum(0x351953,x,3,s*z,r*.74,2,r*.74,10);
        b.drum(gold,x,4,s*z,r*.39,2,r*.39,8);
      }
      b.rail(lilac,[4,3,s*12],[18,3,s*31],1.15);
      b.rail(lilac,[4,3,s*12],[-8,3,s*32],1.15);
    });
    wing.position.z = s*5;
    return {s,wing};
  });
  return (t,speed,aim,mode,phase)=>{
    const warn=phase==='warn',stun=phase==='stun';
    shell.position.y = stun?22:43+4*Math.sin(t*4);
    shell.rotation.z = stun?-.3:Math.sin(t*3)*.08;
    for(const {wing,s} of wings) {
      wing.rotation.x = -s*(stun?.46:.17+Math.sin(t*(warn?23:12))*.4);
      wing.rotation.y = s*(warn?.15:0);
    }
  };
}

function boss({body,part}) {
  const ruby = 0xbb2044, wine = 0x661b3c;
  part('bell-foundation',body,b=>{
    b.drum(ink,0,9,0,93,18,88,24);
    b.drum(brass,0,18,0,91,7,91,24);
    b.drum(wine,0,26,0,89,10,82,24);
    b.teeth(iron,0,13,0,90,12,13,15,24);
    b.ring(gold,0,31,0,80,3,'y',30);
  });
  const arms = part('bell-carillon',body,b=>{
    for(let i=0;i<6;i++) {
      const a = (i+.5)*TAU/6;
      const x = Math.cos(a)*77, z = Math.sin(a)*77;
      b.drum(ink,x,42,z,11,31,9,10);
      b.drum(brass,x,56,z,10,8,13,10);
      b.drum(gold,x,60,z,13,3,13,10);
      b.drum(ink,x,62,z,9,2,9,10);
    }
    for(let i=0;i<6;i++) {
      const a = i*TAU/6, dx=Math.cos(a), dz=Math.sin(a);
      const x=dx*126, z=dz*126;
      b.box(ink,dx*92,41,dz*92,64,18,21,[0,-a,0]);
      b.box(ruby,dx*92,51,dz*92,60,8,17,[0,-a,0]);
      for(const s of sides) b.rail(gold,[dx*71-dz*s*11,47,dz*71+dx*s*11],[x-dz*s*11,47,z+dx*s*11],2);
      b.drum(gold,x,26,z,23,7,20,14);
      b.drum(wine,x,38,z,21,19,17,14);
      b.drum(ruby,x,55,z,17,18,14,14);
      b.ring(gold,x,63,z,14,2.3,'y',14);
      b.drum(ink,x,66,z,12,7,9,14);
      b.bulb(0xff5e45,x,69,z,7,5,7);
    }
  });
  const clock = part('bell-clock',body,b=>{
    b.drum(ink,0,48,0,75,28,73,28);
    b.drum(brass,0,62,0,77,7,75,28);
    b.teeth(gold,0,64,0,76,9,7,10,30);
    b.drum(wine,0,72,0,73,14,64,28);
    b.drum(ruby,0,84,0,65,13,57,28);
    b.ring(gold,0,90,0,57,3);
    b.drum(ink,0,92,0,55,6,54,32);
    b.ring(brass,0,96,0,36,1.5);
    b.teeth(ivory,0,95,0,47,6,3,2,48);
    b.teeth(gold,0,96,0,45,13,4,4,12);
    b.drum(wine,0,97,0,32,6,30,24);
    b.drum(ruby,0,106,0,28,14,25,24);
    b.drum(brass,0,114,0,27,6,24,24);
    b.ring(gold,0,117,0,21,3);
  });
  const dial = part('bell-dial',clock,b=>{
    b.box(ember,35,101,0,38,4,4);
    b.box(ivory,-14,102,22,26,4,5,[0,1,0]);
    b.teeth(brass,0,115,0,27,9,6,4,8);
  });
  const heart = part('bell-heart',clock,b=>{
    b.drum(0xff4673,0,119,0,19,8,20,8);
    b.drum(0xff93b4,0,128,0,20,11,9,8);
    b.drum(ivory,0,135,0,9,4,1,8);
  },true);
  return (t,speed,aim,mode,phase,dt)=>{
    const warn=phase==='warn',stun=phase==='stun';
    if (!stun) {
      arms.rotation.y += dt*(warn?.8:.12);
      dial.rotation.y -= dt*(warn?3:1);
    }
    arms.position.y = stun?-13:warn?12+Math.sin(t*15)*2:0;
    clock.position.y = stun?-14:Math.sin(t*2)*2;
    heart.rotation.y=t;
    heart.position.y = warn?5+Math.sin(t*13)*4:0;
  };
}
export const machines = {crab,moth,boss};
