import { makeArena } from '../story/meadow.js';
import { makeRider } from './crew.js';
import { clamp, cover, damage } from './match.js?v=0.2.2';

const colors = { duck: '#e9472e', bear: '#206dbc' };
const sides = ['duck', 'bear'];
const tau = 2 * Math.PI, orbHeight = 1.13;
const tilt = .70, rise = Math.sqrt(1-tilt*tilt);

export function makeView() {
  const canvas = document.querySelector('#scene'), fx = document.querySelector('#fx');
  const c = fx.getContext('2d');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false});
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8eff6);
  scene.fog = new THREE.Fog(0xfff7df,21,63);
  const sun = new THREE.DirectionalLight(0xffedda,.535);
  sun.position.set(-15,32,14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{near:3,far:85,left:-24,right:24,top:19,bottom:-19});
  sun.shadow.bias = -.00055;
  sun.shadow.normalBias = .038;
  scene.add(sun,sun.target,new THREE.HemisphereLight(0xfffdf2,0xffdeb6,.56));
  const animate = makeArena(scene,cover);
  const riders = Array.from({length:6},(_,id) => {
    const rider = makeRider(sides[Math.floor(id/3)],id%3);
    rider.baseScale = rider.root.scale.x;
    scene.add(rider.root);
    return rider;
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.69,1.8,72),
    new THREE.MeshBasicMaterial({color:0xffeb64}));
  ring.rotation.x = -Math.PI/2;
  scene.add(ring);
  const intro = new THREE.PerspectiveCamera(38,1,.15,100);
  intro.position.set(0,5,12);
  intro.lookAt(0,1,0);
  const cam = new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
  let w, h, ratio, aspect, cx, cz, scale, follow, events = [], clock = 0;
  const X = x => (x - cx)*scale + w/2;
  const Y = (z, height=0) => ((z - cz)*tilt - height*rise)*scale + h/2;

  function resize() {
    w = innerWidth;
    h = innerHeight;
    ratio = Math.min(devicePixelRatio || 1, 1.7, Math.sqrt(3200000/(w*h)));
    aspect = w/h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w,h,false);
    fx.width = Math.round(w*ratio);
    fx.height = Math.round(h*ratio);
    c.setTransform(ratio,0,0,ratio,0,0);
    intro.aspect = aspect;
    intro.fov = 360/Math.PI * Math.atan(Math.max(.34, .47/aspect));
    intro.updateProjectionMatrix();
    follow = null;
  }
  window.addEventListener('resize',resize);
  resize();

  function title(team,dt) {
    scene.fog.near = 21;
    const half = Math.tan(intro.fov*Math.PI/360) * aspect * 11.55;
    const x = half*(aspect < 1.52 ? .48 : .395);
    for (const [id,rider] of riders.entries()) {
      const sign = id === 0 ? -1 : 1, active = sides[id/3] === team;
      rider.root.visible = id%3 === 0;
      if (!rider.root.visible) continue;
      const yaw = Math.PI/2 + sign*.73;
      const aim = Math.PI/2 + sign*.51 + Math.sin(clock*.9 + id)*.065;
      const factor = Math.min(1, half/6.6) * (active ? 1.42 : 1.32);
      rider.root.scale.setScalar(rider.baseScale*factor);
      rider.update({ x:x*sign,z:1.36,yaw,aim,speed:0,distance:0,hit:0,shot:0 },clock,dt);
      if (active) {
        ring.position.set(x*sign,.025,1.36);
        ring.scale.setScalar(factor*(1.03+.02*Math.cos(clock*3)));
      }
    }
    renderer.render(scene,intro);
  }

  // Follow the driver without rotating the camera. The controls stay aligned
  // to the screen, even on a relay handoff or when reversing along a shore.
  function track(g,dt) {
    const p = g.units[g.active];
    const live = g.units.filter(u => u.hp);
    const spread = Math.max(0,...live.map(u => Math.abs(u.x-p.x)));
    const target = Math.max(16,18.5*aspect,Math.min(22.4*aspect,25+spread*.49));
    const snap = g.active !== follow;
    const ease = snap ? 1 : 1 - Math.exp(-dt*4);
    scale = snap ? w/target : scale + (w/target-scale)*ease;
    const halfX = w/(2*scale), halfY = h/(2*scale);
    const side = Math.max(0,20-halfX), back = Math.max(0,15.4-halfY/tilt);
    const x = clamp(p.x*.68,-side,side);
    const z = clamp(p.z*.65-1.1,-back,back);
    cx = snap ? x : cx + (x-cx)*ease;
    cz = snap ? z : cz + (z-cz)*ease;
    follow = g.active;
    return live;
  }

  // Screen positions and pointer coordinates are both in CSS pixels.
  // Use the same plane as the coloured balls, including its foreshortening.
  function aimOrigin(g) {
    if (follow !== g.active) return null;
    const p = g.units[g.active];
    return {x:X(p.x),y:Y(p.z,orbHeight)};
  }

  function field(g,dt) {
    const live = track(g,dt);
    const p = g.units[g.active];
    const halfX = w/(2*scale), halfY = h/(2*scale);
    cam.position.set(cx,40*tilt,cz+40*rise);
    cam.lookAt(cx,0,cz);
    Object.assign(cam,{left:-halfX,right:halfX,top:halfY,bottom:-halfY});
    cam.updateProjectionMatrix();
    scene.fog.near = 51;
    for (const u of g.units) {
      const rider = riders[u.id];
      rider.root.visible = u.hp > 0;
      rider.root.scale.setScalar(rider.baseScale);
      if (u.hp) rider.update(u,clock,dt);
    }
    ring.visible = p.hp > 0;
    ring.position.set(p.x,.025,p.z);
    ring.scale.setScalar(1+.035*Math.sin(clock*6));
    renderer.render(scene,cam);
    for (const u of live) tags(u,u===p);
    for (const b of g.orbs) orb(b);
    events = events.filter(e => splash(e,g.time-e.start));
  }

  function disk(x,y,r,fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x,y,r,0,tau);
    c.fill();
  }
  function chevron(x,y,a,s,color) {
    c.save();
    c.translate(x,y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(s,0);
    c.lineTo(-s*.7,s*.85);
    c.lineTo(-s*.32,0);
    c.lineTo(-s*.7,-s*.85);
    c.closePath();
    c.fillStyle = color;
    c.strokeStyle = '#fff8e0';
    c.lineWidth = Math.max(1.5,s*.22);
    c.fill();
    c.stroke();
    c.restore();
  }
  function tags(u,active) {
    const x = X(u.x), y = Y(u.z), color = colors[u.team];
    const size = clamp(scale,21,62);
    if (x < 8 || x > w-8 || y < 8 || y > h-8) {
      chevron(clamp(x,16,w-16),clamp(y,16,h-16),Math.atan2(y-h/2,x-w/2),size*.26,color);
      return;
    }
    if (active) {
      const a = u.yaw;
      chevron(X(u.x+2.08*Math.cos(a)),Y(u.z+2.08*Math.sin(a)),
        Math.atan2(Math.sin(a)*tilt,Math.cos(a)),size*.235,'#8a5423');
    }
    if (u.boost) {
      for (let i=-1;i<=1;i++) {
        const a = u.yaw+i*.38, dir = -Math.sign(u.burst);
        c.beginPath();
        c.strokeStyle = '#fff6af';
        c.lineWidth = size*.088;
        c.moveTo(x+dir*size*1.5*Math.cos(a),y+dir*size*1.5*tilt*Math.sin(a));
        c.lineTo(x+dir*size*2.5*Math.cos(a),y+dir*size*2.5*tilt*Math.sin(a));
        c.stroke();
      }
    }
    const width = size*(active ? 1.51 : 1.21), height = Math.max(4,size*.15);
    const by = Math.max(14,y - scale*1.93);
    c.fillStyle = active ? '#ffdb4a' : '#fff4cd';
    c.beginPath();
    c.roundRect(x-width/2-2,by-2,width+4,height+4,height);
    c.fill();
    c.fillStyle = '#64382b';
    c.fillRect(x-width/2,by,width,height);
    c.fillStyle = u.hit > .13 ? '#fff' : color;
    c.fillRect(x-width/2,by,width*u.hp/100,height);
    if (active) {
      c.font = '900 '+Math.round(.41*size)+'px Microsoft YaHei,sans-serif';
      c.fillStyle = '#693a21';
      c.strokeStyle = '#fff1af';
      c.lineWidth = 3.5;
      c.textAlign = 'center';
      c.strokeText('你',x,by-7);
      c.fillText('你',x,by-7);
    }
  }
  function orb(b) {
    const x = X(b.x), y = Y(b.z,orbHeight), r = Math.max(5,.24*scale);
    const color = colors[b.team];
    disk(x,Y(b.z),r*.72,'#58362244');
    c.lineCap = 'round';
    for (let i=0;i<2;i++) {
      c.beginPath();
      c.moveTo(x-b.dx*r*(i?2.3:3.4),y-b.dz*r*(i?2.3:3.4)*tilt);
      c.lineTo(x,y);
      c.lineWidth = r*(i?.52:1.2);
      c.strokeStyle = i ? '#fff9cd' : color+'90';
      c.stroke();
    }
    disk(x,y,r*1.14,'#fff5b5');
    disk(x,y,r,color);
    disk(x-r*.17,y-r*.21,r*.48,'#fffbe6');
  }
  function splash(e,age) {
    const big = e.type === 'out', hit = e.type === 'hit';
    const t = age / (big ? .86 : hit ? .56 : .25);
    if (t >= 1) return false;
    const x = X(e.x), y = Y(e.z,1.2), color = colors[e.team];
    c.save();
    c.globalAlpha = 1-t*t;
    for (let i=0;i<(big?19:7);i++) {
      const a = i*2.4, r = Math.sqrt(t)*(1+i%4*.32)*scale*(big?1.45:.67);
      const xx = x+Math.cos(a)*r, yy = y+Math.sin(a)*r-4*t*(1-t)*scale*.64;
      disk(xx,yy,scale*(big?.22:.09)*(1-t*.68),[color,'#fff7dc','#ffcf36'][i%3]);
    }
    if (hit) {
      c.font = '900 '+Math.max(14,scale*.53)+'px Arial';
      c.lineWidth = 3;
      c.textAlign = 'center';
      c.fillStyle = '#fff8d8';
      c.strokeStyle = '#793325';
      c.strokeText('−'+damage,x,y-scale*(1+1.5*t));
      c.fillText('−'+damage,x,y-scale*(1+1.5*t));
    }
    c.restore();
    return true;
  }

  return {
    info(g) {
      // Inspect the rendered mesh's local +X axis, independently of simulation aim.
      const world = g && riders[g.active].root.getObjectByName('bubble-wand').matrixWorld.elements;
      return {gpu,draws:renderer.info.render.calls,renderedAim:world && Math.atan2(world[2],world[0])};
    },
    aimOrigin,
    pointerAngle(g,point) {
      if (follow !== g.active) track(g,0);
      const origin = aimOrigin(g);
      const dx = point.x-origin.x, dy = point.y-origin.y;
      if (dx*dx + dy*dy < 9) return g.units[g.active].aim;
      return Math.atan2(dy/tilt,dx);
    },
    reset() { events = []; follow = null; ring.visible = true; },
    effect(type,u,g) {
      if (['hit','out','pop'].includes(type))
        events.push({type,x:u.x,z:u.z,team:u.team,start:g.time});
    },
    draw(g,team,dt) {
      clock += dt;
      c.clearRect(0,0,w,h);
      animate(clock,!g);
      if (g) field(g,dt);
      else title(team,dt);
    },
  };
}
