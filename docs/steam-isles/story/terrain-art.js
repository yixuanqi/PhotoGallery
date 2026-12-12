// Static brushwork and silhouettes share the physical footprint of the field.
import { add, mat as M } from './kit.js';
import { paths, ringRadius, mudPatches } from '../bay/terrain.js?v=0.13.0';

const {sin,cos,abs,PI}=Math;

// Road and clay details all share a single lit, shadow-receiving mesh.
export function surfaceArt(scene,mapId,rnd) {
  const positions=[],colors=[],faces=[];
  function dab(ink,x,z,w,d,angle=0,y=.013,rough=false) {
    const start=positions.length/3, count=rough ? 36 : 7;
    const c=cos(angle),s=sin(angle);
    const point=(a,b)=>{
      positions.push(x+a*c-b*s,y,z+a*s+b*c);
      colors.push(ink>>16,(ink>>8)&255,ink&255);
    };
    point(0,0);
    for (let i=0;i<count;i++) {
      const t=i*2*PI/count;
      const k=rough ? 1+.072*sin(3*t+x)+.046*cos(5*t+z)+.028*sin(9*t) : 1;
      point(k*w*cos(t),k*d*sin(t));
      faces.push(start,start+1+(i+1)%count,start+1+i);
    }
  }
  function puddle(x,z,w,d,angle) {
    dab(0x945434,x,z,w*.998,d*.98,angle,.012,true);
    dab(0xc57c50,x,z,w*.93,d*.89,angle,.015,true);
    dab(0x91543d,x,z,w*.7,d*.61,angle,.018,true);
    dab(0xad6f4b,x,z,w*.66,d*.53,angle,.021,true);
    for (let i=0;i<36;i++) {
      const t=i*PI/18, r=.74+rnd()*.47;
      const a=w*cos(t)*r,b=d*sin(t)*r,size=.035+rnd()*.08;
      dab(i%3 ? 0x894a32 : 0xe9a971,x+a*cos(angle)-b*sin(angle),
        z+a*sin(angle)+b*cos(angle),size*1.48,size,.24*sin(t),.025);
    }
    for (const s of [-1,1]) {
      const u=x+s*w*.26*cos(angle), v=z+s*(.2*d+w*.26*sin(angle));
      dab(0xf1bf83,u,v,.36,.057,0,.027);
      dab(0xffebb1,u-s*.27,v+.12,.17,.047,0,.027);
      dab(0xffebb1,u+s*.55,v,.061,.05,0,.027);
    }
  }
  function tracks(x,z,angle) {
    for (const s of [-1,1]) {
      const mark=(r,ink,w,d)=>dab(ink,x-s*r*sin(angle),z+s*r*cos(angle),w,d,angle);
      mark(.71+.018*rnd(),0xc98544,.33+.06*rnd(),.067);
      mark(.57,0xffe692,.19,.042);
      mark(1.33+.28*rnd(),rnd()<.5 ? 0xffedb1 : 0xde9547,.045+.108*rnd(),.065);
    }
  }
  const road=paths[mapId], {long,small}=mudPatches[mapId];
  for (let i=0;i<4;i++) for (const s of [-1,1]) {
    const theta=i*PI/2, c=cos(theta), k=sin(theta);
    const turn=(x,z)=>[c*x-s*k*z,k*x+s*c*z];
    puddle(...turn(small[0],small[1]),small[2],small[3],theta);
    if (s>0 || long[1]) {
      const [u,v,w,d]=long;
      puddle(...turn((u+v)/2,(u-v)/2),w/Math.SQRT2,d/Math.SQRT2,theta+s*PI/4);
    }
    for (let j=1;j<road.length;j++) {
      const [x,z]=road[j-1],dx=road[j][0]-x,dz=road[j][1]-z;
      const length=Math.hypot(dx,dz),angle=theta+s*Math.atan2(dz,dx);
      for (let n=.29;n<length;n+=.57) tracks(...turn(x+dx*n/length,z+dz*n/length),angle);
    }
  }
  if (mapId==='isles') for (let i=0;i<330;i++) {
    const a=2*PI*i/330;
    tracks(ringRadius*cos(a),ringRadius*sin(a),a+PI/2);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const paint=M.bright.clone();
  paint.color.setHex(0xffffff);
  paint.vertexColors=true;
  const brushwork=new THREE.Mesh(geometry,paint);
  brushwork.receiveShadow=true;
  scene.add(brushwork);
}

function sapling(props,x,y,z,s,tint) {
  add(props,'post',M.woodWarm,x,y+.39*s,z,.12*s,.78*s,.12*s);
  if (tint===M.pine) {
    add(props,'cone',M.pine,x,y+.76*s,z,.61*s,1.14*s,.61*s);
    add(props,'cone',M.leaf,x,y+1.25*s,z,.48*s,1.14*s,.48*s);
  } else {
    add(props,'oval',tint,x,y+1.06*s,z,.68*s,.74*s,.63*s);
    add(props,'oval',tint,x+.34*s,y+.87*s,z+.12*s,.49*s,.52*s,.52*s);
    add(props,'oval',tint===M.treeFoliageSakura ? M.peach : M.lime,
      x-.24*s,y+1.38*s,z+.04*s,.38*s,.39*s,.41*s);
  }
}

function cottage(props,x,z) {
  add(props,'box',M.hullCream,x,.94,z,1.94,1.3,1.46);
  for (const s of [-1,1]) {
    add(props,'box',M.berry,x+s*.57,1.7,z,1.52,.18,1.85,-s*.59);
    add(props,'box',M.brown,x+s*.57,1.7,z+.92,1.55,.18,.074,-s*.59);
    add(props,'box',M.woodWarm,x+s*.92,.92,z+.73,.12,1.24,.09);
    add(props,'box',M.teal,x+s*.61,1.02,z+.74,.38,.48,.08);
    add(props,'box',M.bright,x+s*.61,1.02,z+.79,.05,.48,.04);
  }
  add(props,'box',M.hullCream,x,1.51,z,.82,.82,1.44,PI/4);
  add(props,'post',M.ochre,x,1.72,z+.74,.17,.08,.17,0,PI/2);
  add(props,'box',M.woodWarm,x,.81,z+.74,.55,.98,.083);
  add(props,'box',M.stairStone,x,.31,z+.97,.78,.22,.49);
  add(props,'box',M.stairMoss,x+.64,1.95,z-.37,.32,.86,.38);
  add(props,'box',M.brown,x+.64,2.39,z-.37,.44,.16,.49);
}

export function terrainCover(props,x,z,r,kind) {
  const tint=z>abs(x) ? M.treeFoliageSakura : -z>abs(x) ? M.pine :
    -x>abs(z) ? M.ochre : M.treeFoliage1;
  add(props,'post',M.earthCliff,x,.19,z,r,.38,r);
  if (kind==='farm') {
    cottage(props,x,z);
  } else if (kind==='bluff') {
    // A cut stone face on the near side, grass and a small tree on the crown.
    add(props,'post',M.stairMoss,x,.62,z,.95*r,.62,.95*r);
    add(props,'post',M.stairStone,x-.08*r,1.12,z-.08*r,.81*r,.48,.80*r);
    add(props,'post',M.treeFoliage1,x-.08*r,1.39,z-.08*r,.82*r,.15,.81*r);
    add(props,'oval',M.treeFoliage2,x-.08*r,1.48,z-.08*r,.76*r,.17,.76*r);
    sapling(props,x-.27*r,1.55,z-.19*r,.66,tint);
    for (let j=-1;j<=1;j++) {
      const a=.63*j+.12, h=.84+.16*j;
      add(props,'post',j ? M.stairStone : M.stairMoss,
        x+.67*r*sin(a),h*.5,z+.67*r*cos(a),.30*r,h,.30*r);
    }
  } else {
    add(props,'oval',M.treeFoliage1,x,.44,z,r,.73,r);
    add(props,'oval',M.treeFoliage2,x,.69,z-.11*r,.85*r,.67,.84*r);
    sapling(props,x-.25*r,1.07,z-.12*r,1.04,tint);
    sapling(props,x+.35*r,.97,z+.12*r,.72,tint);
  }
  for (let i=0;i<7;i++) {
    if (kind==='farm' && i===3) continue;
    const angle=(i-3)*.53, px=x+.79*r*sin(angle), pz=z+.79*r*cos(angle);
    const h=.54+.13*sin(4*i);
    add(props,'oval',i%2 ? M.lime : M.treeFoliage1,px,h,pz,.184*r,.32,.184*r);
    add(props,'bud',i%2 ? M.bright : M.accentYellow,px,h+.3,pz,.139,.15,.139);
  }
}
