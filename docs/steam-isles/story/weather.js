import { seed } from './paint.js';
import { river } from '../bay/tides.js?v=0.13.0';
import { ferry, lanes, toWorld } from '../bay/ferry.js?v=0.13.0';
import { isles } from '../bay/expedition.js?v=0.13.0';

const {PI,cos,sin}=Math;
const tau=2*PI;
const edge=isles.bounds.x;
const flat=-PI/2, facing=-Math.asin(.70);
const mix=(a,b,x)=>a+(b-a)*x;

// Change the colour of the light on the world, never the HUD or the aiming
// surface. Keep the original scene palette for the title and smaller arenas.
function lighting(scene,sun,hemi) {
  const inks=[
    [sun.color,0xffac50,0x799eff,0x9fcbff],
    [hemi.color,0xffdfdf,0x849be9,0xc2e0f3],
    [hemi.groundColor,0xff9673,0x9879bb,0x9cb6d2],
    [scene.fog.color,0xffcb83,0x49578f,0x95bbd7],
  ].map(([ink,...tones])=>[ink,ink.clone(),...tones.map(t=>new THREE.Color(t))]);
  const direct=sun.intensity, fill=hemi.intensity;
  // A warm fill keeps the four crew liveries distinct after dark. Only
  // touch the actors' vertex paint, never shared terrain or hit emission.
  const actors=new Map(), gain=new THREE.Color();
  function findPaint({material:m}) {
    if (m?.isMeshToonMaterial && m.vertexColors && !actors.has(m))
      actors.set(m,m.color.clone());
  }
  return ({sunset=0,night=0,rain=0}={})=>{
    if (!actors.size) for (const child of scene.children) {
      if (child.name.includes('-rider-') || child.name.endsWith('-castle')) child.traverse(findPaint);
    }
    gain.setRGB(1+.78*night+.18*rain,1+.39*night+.12*rain,1+.09*night+.13*sunset);
    for (const [m,ink] of actors) m.color.copy(ink).multiply(gain);
    for (const [ink,base,gold,blue,cloud] of inks) {
      ink.copy(base).lerp(gold,sunset).lerp(blue,night).lerp(cloud,rain*(.85-.62*night));
    }
    sun.intensity=mix(direct+.045*sunset-.15*night,.27,rain);
    hemi.intensity=mix(fill-.06*night,.62-.065*night,rain);
  };
}

// All motes, lamps and reflections in a layer use one transparent draw.
// The pivot is in world units, so light behind a car stays occluded.
function layer(root,name,geometry,count,color,options={}) {
  const material=new THREE.MeshBasicMaterial({
    color,transparent:true,depthWrite:false,fog:false,...options,
  });
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  mesh.name=name;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(mesh);
  const pivot=new THREE.Object3D();
  function mark(x,y,z,width,height,tilt=facing,spin=0) {
    pivot.position.set(x,y,z);
    pivot.scale.set(width,height,1);
    pivot.rotation.set(tilt,0,spin);
    pivot.updateMatrix();
    mesh.setMatrixAt(mesh.count++,pivot.matrix);
  }
  return (opacity,draw)=>{
    mesh.visible=opacity>.001;
    if (!mesh.visible) return;
    material.opacity=opacity;
    mesh.count=0;
    draw(mark);
    mesh.instanceMatrix.needsUpdate=true;
  };
}

function glowTexture(core) {
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=64;
  const c=sheet.getContext('2d');
  const edge=c.createRadialGradient(32,32,0,32,32,32);
  edge.addColorStop(0,'#ffffff');
  if (core) edge.addColorStop(.17,'#ffffff');
  edge.addColorStop(.25,core ? '#ffffff77' : '#ffffffa3');
  edge.addColorStop(.56,'#ffffff32');
  edge.addColorStop(1,'#ffffff00');
  c.fillStyle=edge;
  c.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(sheet);
}

function showers(root,rnd) {
  const drops=Array.from({length:720},()=>({
    x:80*rnd()-40,z:80*rnd()-40,speed:1.4+.7*rnd(),offset:rnd(),
  }));
  const strokes=layer(root,'rain-strokes',new THREE.PlaneGeometry(),drops.length,0xeafaff);
  const circles=layer(root,'rain-ripples',new THREE.RingGeometry(.85,1,14),drops.length,0xd3ffff);
  return (t,rain)=>{
    strokes(.52*rain,paint=>{
      for (const d of drops) {
        const h=1-(d.speed*t+d.offset)%1;
        paint(d.x-1.9*h,.31+8*h,d.z,.042,.31*d.speed,facing,-.32);
      }
    });
    circles(.42*rain,paint=>{
      for (const d of drops) {
        const f=(d.speed*t+d.offset)%1;
        if (f>.22 || Math.max(Math.abs(d.x),Math.abs(d.z))>edge-.26) continue;
        const r=.07+.95*f;
        paint(d.x,.14,d.z,r,r,flat);
      }
    });
  };
}

function shoreline(root,rnd,quad,spark) {
  // Let the waterline glitter between the bridges. Avoid the capture circle
  // so these small reflections cannot be mistaken for scoring indicators.
  const glints=[];
  for (let i=0;i<136;i++) {
    const angle=rnd()*tau, r=river.radius+(rnd()-.5)*4.5;
    const x=r*cos(angle), z=r*sin(angle);
    if (Math.min(Math.abs(x),Math.abs(z))>river.deck+.25) glints.push({x,z});
  }
  const ringCount=glints.length;
  for (const lane of lanes) for (let j=0;j<31;j++) {
    const u=j<6 ? 11.7+2.5*rnd() : 21.4+(edge*Math.SQRT2-ferry.half-22)*rnd();
    glints.push(toWorld(lane,u,(rnd()-.5)*5.6));
  }
  const shine=layer(root,'water-glints',quad,glints.length,0xffe4a4,spark);
  const fireflies=Array.from({length:120},(_,i)=>{
    const a=tau*rnd(), r=(i>=88 ? edge-7 : i%3 ? 14 : 21)+rnd()*5;
    return {x:r*cos(a),z:r*sin(a),s:rnd()+.5};
  });
  const lights=layer(root,'fireflies',quad,fireflies.length,0xffef79,spark);
  return (t,{night,sunset,rain},atFerry)=>{
    shine((.65*sunset+.78*night)*(1-.6*rain),paint=>{
      for (let i=0;i<(atFerry ? glints.length : ringCount);i++) {
        const {x,z}=glints[i];
        const f=.5+.5*sin(t*2.24+i*7.25);
        paint(x+.23*sin(t+i),.145,z,.36+.89*f,.04+.19*f,flat);
      }
    });
    lights(night*(1-.8*rain),paint=>{
      for (const [i,w] of fireflies.entries()) {
        const a=t*w.s+i*4;
        const glow=.44+.39*sin(1.76*a);
        paint(w.x+.7*cos(a),1.06+.33*sin(a*1.23),w.z+.58*sin(a*.8),glow,glow);
      }
    });
  };
}

function harbour(root,quad,spark) {
  const posts=[];
  for (const lane of lanes) for (const sign of [-1,1]) {
    const r=river.radius+sign*(river.span-.23), edge=river.deck-.105;
    posts.push({x:lane.sx*r,z:lane.sz*edge},{x:lane.sx*edge,z:lane.sz*r});
  }
  const entrances=[];
  for (const lane of lanes) for (const side of [-1,1]) for (const end of [-1,1]) {
    entrances.push({id:lane.id,...toWorld(lane,ferry.center+side*(ferry.width+.37),end*(ferry.half-.62))});
  }
  const lamps=layer(root,'bridge-lanterns',quad,posts.length+1,0xffbf52,spark);
  const landing=layer(root,'open-ferry-buoys',quad,entrances.length,0x52ffcf,spark);
  const pools=layer(root,'lantern-pools',quad,posts.length+1,0xff9743,{
    map:glowTexture(false),blending:THREE.AdditiveBlending,
  });
  return (t,w,bridges)=>{
    // During a shower the safe main bridges are lit even in daylight.
    const brightness=Math.max(w.lamps,.8*w.rain);
    lamps(brightness,paint=>{
      for (const p of posts) paint(p.x,.53,p.z,1.85,1.85);
      const size=4+.29*sin(2.3*t);
      paint(0,2.86,.69,size,size);
    });
    pools(.49*brightness,paint=>{
      for (const p of posts) paint(p.x,.175,p.z,4.7,4.7,flat);
      paint(0,.12,0,7.8,7.8,flat);
    });
    landing(bridges && !bridges.warning ? brightness*.65 : 0,paint=>{
      for (const p of entrances) if (p.id%2===bridges.pair) paint(p.x,.57,p.z,2.3,2.3);
    });
  };
}

export function makeWeather(scene,sun,hemi) {
  const root=new THREE.Group();
  root.name='island-weather';
  root.visible=false;
  scene.add(root);
  const daylight=lighting(scene,sun,hemi);
  // Keep scenery randomness independent of the match and the team AI.
  const rnd=seed(24012), quad=new THREE.PlaneGeometry();
  const spark={map:glowTexture(true),blending:THREE.AdditiveBlending};
  const rain=showers(root,rnd);
  const bank=shoreline(root,rnd,quad,spark);
  const glow=harbour(root,quad,spark);
  return g=>{
    if (!g?.weather) {
      if (root.visible) daylight();
      root.visible=false;
      return;
    }
    root.visible=true;
    const {weather,elapsed,ferry}=g;
    daylight(weather);
    rain(elapsed,weather.rain);
    bank(elapsed,weather,!!ferry);
    glow(elapsed,weather,ferry);
  };
}
