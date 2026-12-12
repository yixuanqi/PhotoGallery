import { group, add, mat as M, batch } from './kit.js';
import { seed } from './paint.js';
import { windmill } from './windmill.js';

function tree(root,x,y,z,s,m) {
  add(root,'post',M.woodWarm,x,y+s*.76,z,.225*s,1.55*s,.225*s);
  add(root,'oval',M.brown,x,y,z,.46*s,.26*s,.4*s);
  for(const [dx,dy,dz,r] of [[0,1.68,0,.95],[.52,1.44,.32,.69],[-.52,1.51,-.25,.73],
    [-.29,1.55,.53,.66],[.25,2.16,-.12,.69]]) {
    add(root,'oval',m,x+dx*s,y+dy*s,z+dz*s,r*s,r*s,r*s);
  }
}

function fence(root,x,z,n) {
  for(let i=0;i<=n;i++){
    add(root,'box',M.woodWarm,x+i*1.46,.5,z,.2,1.10,.22,.04*Math.cos(i));
    add(root,'box',M.hullCream,x+i*1.46,1.00,z,.235,.16,.25);
    if(i<n)for(const y of [.34,.76])
      add(root,'box',M.boards,x+.73+i*1.46,y,z+.03,1.48,.14,.13,.02*Math.sin(i));
  }
}

function sign(root,x,z) {
  add(root,'post',M.woodWarm,x,.88,z,.115,1.76,.115);
  add(root,'box',M.brown,x,1.4,z,1.98,.84,.16,-.06);
  add(root,'box',M.boards,x,1.4,z+.08,1.86,.71,.06,-.06);
  add(root,'box',M.hullCream,x+.35,1.38,z+.128,.72,.12,.04,-.06);
  for(const s of [-1,1])add(root,'box',M.hullCream,x+.59,1.37+s*.099,z+.13,.35,.125,.045,-s*.72);
  for(const [xx,y,r] of [[-.45,1.39,.19],[-.34,1.53,.133]])add(root,'oval',M.accentYellow,x+xx,y,z+.14,r,r*.84,.042);
  add(root,'oval',M.accentCoral,x-.18,1.51,z+.14,.081,.047,.03);
  add(root,'bud',M.trackShoe,x-.31,1.56,z+.184,.03,.03,.02);
}

export function flowers(root,x,z,m,scale=1,y=0) {
  const h=.28*scale;
  add(root,'bud',M.leaf,x,y+h*.48,z,.036,h*.65,.04,-.06);
  add(root,'bud',M.lime,x+.07,y+h*.5,z,.135*scale,.042,.05,.63);
  for(let petal=0;petal<5;petal++){
    const a=petal*1.257;
    add(root,'bud',m,x+Math.sin(a)*h*.34,y+h+Math.cos(a)*h*.34,z,.084*scale,.094*scale,.067*scale,-a);
  }
  add(root,'bud',M.accentYellow,x,y+h,z+.053,.085*scale,.085*scale,.065*scale);
}

export function meadow(scene,l) {
  const rnd=seed(310+l.id);
  const world=group(scene);
  const far=group(scene);
  const e=l.edge,ditch=l.id===3;
  // Layered hills, airy gaps and distant clusters behind the waterway.
  add(far,'box',M.meadowGrass,0,-1.72,-25,78,2.6,26);
  for(let i=0;i<16;i++) {
    const x=-44+i*5.6;
    add(far,'oval',i%2?M.pine:M.leaf,x,-1,-31-rnd()*7,6+rnd()*5,2.2+rnd()*2.7,6);
    add(far,'oval',i%3?M.treeFoliage2:M.lime,x,-1.5,-22-rnd()*6,4+rnd()*5,2.2+rnd()*2.7,6);
    if(i%2===0)tree(far,x,-1,-16,1+rnd()*.73,M.treeFoliage1);
  }
  batch(far);
  far.traverse(o=>o.castShadow=false);
  const clouds=group(scene);
  for(let i=0;i<10;i++) {
    const x=-45+i*10,y=4.9+rnd()*3.4,z=-22-rnd()*9;
    for(const [dx,dy,r] of [[0,0,1.3],[1.1,-.15,.95],[-1.05,-.2,.9],[.4,.45,.85]])
      add(clouds,'oval',M.cloudWhite,x+dx*2.2,y+dy*1.5,z,r*2.18,r*1.36,r*1.5);
  }
  batch(clouds);
  clouds.traverse(o=>o.castShadow=false);
  const blades=windmill(scene,ditch?-10:e+3.3,1.12,-9.3);
  const water=group(scene);
  add(world,'box',M.river,0,-2.45,0,90,.6,58).castShadow=false;
  for(const side of [-1,1]) {
    const cx=side*(e+10);
    if(ditch && side<0) {
      // Leave the vehicle ramp open behind the duck path.
      for(const [x,z,w,d] of [[-15.06,-4.7,14.84,21.2],[-5.06,-10.7,5.16,9.2],[-5.06,2.53,5.16,6.74]]) {
        add(world,'box',M.earthCliff,x,-1.6,z,w,2.9,d);
        add(world,'box',M.meadowGrass,x,-.14,z,w,.28,d);
      }
    } else {
    add(world,'box',M.earthCliff,cx,-1.55,-4.7,20,2.9,21);
    add(world,'box',M.meadowGrass,cx,-.23,-4.7,20,.41,21.2);
    add(world,'box',M.meadowGrass,cx+side*1.8,-.08,-4.7,16.4,.16,21.2);
    add(world,'box',M.meadowGrass,side*(e+1.8),-.08,3.55,3.6,.16,4.7);
    add(world,'box',M.meadowGrass,side*(e+1.8),-.08,-9.8,3.6,.16,11);
    if(l.id!==2)add(world,'box',M.meadowGrass,side*(e+1.8),-.08,-1.55,3.6,.16,5.5);
    }
    for(let i=0;i<25;i++){
      const x=side*(e+.3+rnd()*14),z=5.78+rnd()*.38;
      add(world,'oval',i%2?M.meadowGrass:M.treeFoliage2,x,-.42,z,.95+rnd()*.73,.48,.83);
    }
    for(let i=0;i<36;i++) {
      const z=-14+rnd()*20;
      const x=side*(e+.13);
      if(z<(ditch?-6.6:-4.65) || z>3.3)add(world,'oval',M.treeFoliage2,x,-.16,z,.45,.36,.78);
      add(world,'oval',i%2?M.stone:M.stairMoss,x-side*.48,-2.22,z,.45+rnd()*.36,.38+rnd()*.45,.58);
    }
    for(let j=0;j<14;j++){
      const x=side*(e+1+rnd()*17);
      const z=(ditch?-7.3:-5.7)-rnd()*7.6;
      if(side>0 && x<e+6)continue;
      tree(world,x,0,z,.7+rnd()*1.3,[M.treeFoliage1,M.treeFoliage2,M.treeFoliageSakura,M.pine][j%4]);
    }
    for(let i=0;i<65;i++){
      const x=side*(e+.37+rnd()*12);
      const z=i%2?(ditch?-6.6:-4.7)-rnd()*2.4:3.76+rnd()*2.1;
      flowers(world,x,z,[M.bright,M.accentYellow,M.blush,M.hullCream][i%4],.56+rnd()*.82);
      add(world,'bud',i%2?M.leaf:M.lime,x+.22,.1,z,.1,.24,.11,.44);
      if(i%6===0)add(world,'oval',M.treeFoliage1,x+.38,.16,z+.31,.48,.35,.42);
    }
    for(let i=0;i<46;i++){
      const x=side*(e+.33+rnd()*11);
      const z=-3.8+rnd()*7;
      if(ditch?z>.5:(x*side>e+3.7 || z>1.4))add(world,'bud',i%2?M.lime:M.treeFoliage2,x,0,z,.07+rnd()*.22,.018,.06);
    }
    for(let i=0;i<18;i++) {
      const x=side*(e+.37+rnd()*9);
      add(world,'oval',M.sand,x,-.022,l.lane+(rnd()-.5)*1.12,.18+rnd()*.26,.043,.12+rnd()*.14);
    }
    fence(world,side<0?-e-10:e+.78,ditch?-6.5:-4.86,6);
  }
  sign(world,ditch?-8.1:-e-1.5,ditch?-6.27:-4.55);
  // A wind-tossed string of little cloth triangles.
  if(l.id===2){
  for(let j=0;j<2;j++) {
    const xa=j===0?-e-.65:e+.65;
    add(world,'post',M.woodWarm,xa,2.55,-6.25,.07,5.1,.07);
    add(world,'oval',M.accentYellow,xa,5.13,-6.25,.14,.14,.14);
  }
  const n=13, step=(e+.65)*2/n;
  for(let i=0;i<n;i++) {
    const x=(i+.5-n/2)*step;
    const y=3.92+1.07*(x/(e+.65))**2;
    const a=Math.atan(2.14*x/(e+.65)**2);
    add(world,'box',M.brown,x,y,-6.25,step*1.08,.037,.037,a);
    add(world,'cone',[M.accentCoral,M.accentYellow,M.hullCream,M.teal][i%4],
      x,y-.29,-6.25,Math.min(.32,step*.46),.58,.052,Math.PI+a*.7);
  }
  }
  for(let i=0;i<95;i++) {
    const x=(rnd()-.5)*38,z=-14+rnd()*29;
    add(water,'bud',i%3?M.foam:M.pond,x,-2.146,z,.1+rnd()*.52,.012,.022+rnd()*.032);
  }
  for(let i=0;i<26;i++) {
    const x=(rnd()-.5)*22,z=4.8+rnd()*7.45,r=.22+rnd()*.35;
    add(water,'post',M.pad,x,-2.123,z,r,.066,r*.83);
    if(i%4===0){
      for(let j=-1;j<=1;j++)add(water,'bud',M.treeFoliageSakura,x+j*.084,-1.98,z,.095,.19,.088,-j*.64);
      add(water,'bud',M.bright,x,-1.99,z+.05,.115,.12,.12);
    }
  }
  batch(water);
  batch(world);
  return time=>{
    blades.rotation.z=-time*.65;
    water.position.z=.22*Math.sin(time*.76);
    water.position.x=.23*Math.sin(time*.53);
    clouds.position.x=5*Math.sin(time*.052);
  };
}
