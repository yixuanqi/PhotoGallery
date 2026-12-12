import { makeBase } from './base.js?v=0.13.0';
import { makeCastle } from './castle.js?v=0.13.0';
import { makeArena } from '../story/meadow.js?v=0.13.0';
import { makeEcho } from './echo-art.js?v=0.13.0';
import { fleck, leaves, skill } from './skill-art.js?v=0.13.0';
import { makeRider } from './crew.js?v=0.13.0';
import { clamp, damage, castleReach } from './match.js?v=0.13.0';
import { makeIsles } from '../story/isles.js?v=0.13.0';
import { radar, dutyBadge } from './radar.js?v=0.13.0';
import { deckHeight } from './tides.js?v=0.13.0';
import { ferryHeight } from './ferry.js?v=0.13.0';
import { fields, sides, factions } from './expedition.js?v=0.13.0';
import { makeCupFlag } from './cup-art.js?v=0.13.0';
import { makeWeather } from '../story/weather.js?v=0.13.0';
import { makePackArt } from '../story/pack-art.js?v=0.13.0';
import { packTypes,canCollect } from './packs.js?v=0.13.0';

const heightAt=(g,u)=>deckHeight(u.x,u.z) || ferryHeight(g.ferry,u.x,u.z);
const colors = Object.fromEntries(sides.map(team=>[team,factions[team].color]));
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
  const hemi=new THREE.HemisphereLight(0xfffdf2,0xffdeb6,.56);
  scene.add(sun,sun.target,hemi);
  const atmosphere=makeWeather(scene,sun,hemi);
  const drawPacks=makePackArt(scene);
  // Build each island only when visited. Terrain and seasonal effects stay
  // in a single group so no previous field remains in the selected view.
  const islands = new Map();
  let island;
  function visit(mapId) {
    if (island?.id===mapId) return;
    if (island) island.root.visible = false;
    if (!islands.has(mapId)) {
      const root = new THREE.Group();
      scene.add(root);
      islands.set(mapId,{id:mapId,root,animate:(mapId==='isles'||mapId==='ferry'?makeIsles:makeArena)(root,fields[mapId].cover,mapId)});
    }
    island = islands.get(mapId);
    island.root.visible = true;
    scene.background.setHex({isles:0xd8eff6,ferry:0xffedc9,bay:0xd8eff6,orchard:0xffebc6,snow:0xd1edfc}[mapId]);
  }
  const castles = sides.map(makeCastle), camps = sides.map(makeBase);
  for (const part of [...castles,...camps]) scene.add(part.root);
  const riders = Array.from({length:sides.length*3},(_,id) => {
    const rider = makeRider(sides[Math.floor(id/3)],id%3);
    rider.applyFlag=makeCupFlag(rider);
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
  const echoes = sides.map(()=>makeEcho(scene,c,X,Y));
  let minimap;
  const cameraUnit = g=>g.units[g.follow ?? g.active];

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

  function title(team,mode,dt,model,flag) {
    for (const echo of echoes) echo.update(null);
    minimap = null;
    sun.position.set(-15,32,14);
    sun.target.position.set(0,0,0);
    const brawl = mode==='brawl';
    scene.fog.near = 21;
    const half = Math.tan(intro.fov*Math.PI/360) * aspect * 11.55;
    const x = half*(aspect < 1.52 ? .48 : .395);
    for (const [i,c] of castles.entries()) {
      camps[i].root.visible = false;
      c.root.visible = mode==='castle' && i<2;
      if (!c.root.visible) continue;
      const side = i ? 1 : -1, shift = Math.sin(clock*.56+i)*.34;
      c.root.scale.setScalar(.68*Math.min(1,half/6.9));
      c.update({x:side*half*1.095,z:-3.6+shift,distance:shift,hp:1,maxHp:1},clock,dt);
    }
    for (const [id,rider] of riders.entries()) {
      const i = id/3, sign = id < (brawl?6:3) ? -1 : 1, active = sides[i] === team;
      rider.root.visible = id%3===0 && (brawl || id<6);
      if (!rider.root.visible) continue;
      const yaw = Math.PI/2 + sign*(brawl ? .58 : .73);
      const aim = Math.PI/2 + sign*.51 + Math.sin(clock*.9 + id)*.065;
      const factor = brawl ? Math.min(1,half/6.9)*(active?1.01:.90) : Math.min(1,half/6.6)*(active?1.42:1.32);
      const tx = brawl ? (i-1.5)*.474*half : x*sign;
      const tz = brawl ? 1.33 : 1.36;
      rider.root.scale.setScalar(rider.baseScale*factor);
      rider.update({ x:tx,z:tz,yaw,aim,speed:0,distance:0,hit:0,shot:0,model },clock,dt);
      rider.applyFlag(active && brawl ? flag : null,team,clock);
      if (active) {
        ring.position.set(tx,.025,tz);
        ring.scale.setScalar(factor*(1.03+.02*Math.cos(clock*3)));
      }
    }
    renderer.render(scene,intro);
  }

  // Follow the driver without rotating the camera. The controls stay aligned
  // to the screen, even on a relay handoff or when reversing along a shore.
  function track(g,dt) {
    const active = cameraUnit(g), brawl = g.mode==='brawl';
    const p = active.respawn ? g.bases[sides.indexOf(active.team)] : active;
    const live = g.units.filter(u => u.hp);
    const spread = Math.max(0,...live.map(u => Math.abs(u.x-p.x)));
    // At the ferry both bridgeheads should be visible from the starting quay.
    const target = brawl ? Math.max(23,Math.min(49,(g.ferry?26.2:25)*aspect)) :
      g.mode!=='relay' ? Math.max(18,20*aspect,Math.min(39.5,aspect*24.8)) :
      Math.max(16,18.5*aspect,Math.min(22.4*aspect,25+spread*.49));
    const snap = active.id !== follow || (active.shield && active.shield>1.96);
    const ease = snap ? 1 : 1 - Math.exp(-dt*4);
    scale = snap ? w/target : scale + (w/target-scale)*ease;
    const halfX = w/(2*scale), halfY = h/(2*scale);
    const side = Math.max(0,(brawl?g.bounds.x+4.5:20)-halfX), back = Math.max(0,(brawl?g.bounds.z+5.5:15.4)-halfY/tilt);
    const x = clamp(p.x*(brawl?1:.68),-side,side);
    const z = clamp(p.z*(brawl?1:.65)-1.1,-back,back);
    cx = snap ? x : cx + (x-cx)*ease;
    cz = snap ? z : cz + (z-cz)*ease;
    follow = active.id;
    return live;
  }

  // Screen positions and pointer coordinates are both in CSS pixels.
  // Use the same plane as the coloured balls, including its foreshortening.
  function aimOrigin(g) {
    if (follow !== g.active) return null;
    const p = g.units[g.active];
    return {x:X(p.x),y:Y(p.z,orbHeight)};
  }

  // Project the exact travel limit only when the cursor is beyond it.
  // A nearby target can still be hit at the front edge of its footprint.
  function reach(p,point) {
    const dx = (point.x-X(p.x))/scale;
    const dz = (point.y-Y(p.z,orbHeight))/(scale*tilt);
    const d = Math.hypot(dx,dz);
    if (d < castleReach+.6) return;
    const fraction = castleReach/d;
    const x = X(p.x+dx*fraction), y = Y(p.z+dz*fraction,orbHeight);
    c.save();
    c.setLineDash([4,5]);
    c.strokeStyle = '#fffad9bf';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(point.x,point.y);
    c.stroke();
    disk(x,y,5,'#794926');
    disk(x,y,3,'#ffe36b');
    if (d > castleReach+2.2) {
      const px = clamp(x,42,w-42), py = clamp(y-15,25,h-16);
      c.font = 'bold 12px Microsoft YaHei,sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#583723d9';
      c.beginPath();
      c.roundRect(px-31,py-15,62,21,9);
      c.fill();
      c.fillStyle = '#fffadc';
      c.fillText('射程边界',px,py);
    }
    c.restore();
  }

  function field(g,dt,point,flag) {
    const live = track(g,dt), brawl = g.mode==='brawl';
    const p = cameraUnit(g);
    sun.position.set(cx-15,32,cz+14);
    sun.target.position.set(cx,0,cz);
    const halfX = w/(2*scale), halfY = h/(2*scale);
    cam.position.set(cx,40*tilt,cz+40*rise);
    cam.lookAt(cx,0,cz);
    Object.assign(cam,{left:-halfX,right:halfX,top:halfY,bottom:-halfY});
    cam.updateProjectionMatrix();
    scene.fog.near = 51;
    for (const [i,c] of castles.entries()) {
      const fort = g.forts[i], base = g.bases[i];
      camps[i].root.visible = !!base;
      if (base) camps[i].update(base,clock,dt);
      c.root.visible = !!fort?.hp && !g.finale;
      if (c.root.visible) {
        c.root.scale.setScalar(1);
        c.update(fort,clock,dt);
        if (brawl) c.root.position.y=deckHeight(fort.x,fort.z);
      }
    }
    for (let i=g.units.length;i<riders.length;i++) riders[i].root.visible = false;
    for (const u of g.units) {
      const rider = riders[u.id];
      rider.root.visible = u.hp > 0;
      rider.applyFlag(brawl && u.id===g.active && u.hp ? flag : null,u.team,clock);
      rider.root.scale.setScalar(rider.baseScale);
      if (u.hp) {
        rider.update(u,clock,dt);
        rider.root.position.y=brawl ? heightAt(g,u)+(u.lift || 0) : 0;
      }
    }
    const replays = [g.echo,...g.botTapes.map(t=>t.echo)];
    echoes.forEach((echo,i)=>echo.update(replays[i],p,clock,dt));
    ring.visible = p.hp > 0;
    ring.position.set(p.x,brawl ? .125+heightAt(g,p) : .025,p.z);
    ring.scale.setScalar(1+.035*Math.sin(clock*6));
    renderer.render(scene,cam);
    if (brawl && p.hp && !g.spectating) for (const pack of g.packs) {
      if (Math.hypot(pack.x-p.x,pack.z-p.z)>10) continue;
      const type=packTypes[pack.kind], can=canCollect(g,p,pack);
      const x=X(pack.x), y=Y(pack.z,2.48);
      const text=can ? type.tip : pack.kind==='shield'?'暂不可护堡':'增益生效中';
      c.save();
      const size=clamp(scale*.39,11,17);
      c.font='900 '+size+'px Microsoft YaHei,sans-serif';
      c.textAlign='center';
      c.textBaseline='middle';
      const half=c.measureText(text).width/2+size*.76;
      c.fillStyle=can ? '#193934ee' : '#413831ba';
      c.beginPath();
      c.roundRect(x-half,y-size*.86,half*2,size*1.72,size);
      c.fill();
      c.lineWidth=1.8;
      c.strokeStyle=can?type.color:'#fff4cd80';
      c.stroke();
      c.fillStyle='#fffada';
      c.fillText(text,x,y);
      c.restore();
    }
    if (brawl) for (const u of live) {
      if (u.drift || u.guard || u.lift) skill(c,u,X(u.x),Y(u.z,heightAt(g,u)),scale,tilt,clock);
    }
    replays.forEach((e,i)=>{
      if (!e) return;
      if (e.enhanced) leaves(c,e,X,Y,scale,clock);
      echoes[i].marks(e,clock,scale,tilt,brawl);
    });
    for (const f of g.forts) if (f.hp) {
      if (brawl && (g.finale || X(f.x)<0 || X(f.x)>w || Y(f.z)<0 || Y(f.z)>h+scale*3)) continue;
      const marked = f.team===g.team ? g.order==='defend' : g.order==='attack' && (!brawl || f===g.focus);
      fortTag(f,marked ? g.order : null);
    }
    if (p.respawn) {
      const b = g.bases[sides.indexOf(p.team)];
      halo(b,'#ffed7d',2.1+.18*Math.cos(clock*6));
    }
    for (const u of live) {
      if (brawl && (X(u.x)<0 || X(u.x)>w || Y(u.z)<0 || Y(u.z)>h+scale)) continue;
      const duty=brawl && g.beacon.chase && !g.spectating && u.duty;
      tags(u,u===p,u.team===g.team && (duty || u.task),g.spectating);
    }
    if (g.intermission) for (const pos of g.incoming) {
      const x = clamp(X(pos.x),20,w-20), y = Y(pos.z);
      const tint = colors[p.team==='duck'?'bear':'duck'];
      halo(pos,tint,1.25+.24*Math.sin(clock*7));
      disk(x,y,13,'#fff4cc');
      disk(x,y,11,tint);
      c.font = '900 16px Arial';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.fillText('!',x,y+6);
    }
    if (point && p.hp && g.mode!=='relay' && !g.intermission) reach(p,point);
    for (const b of g.orbs) orb(b);
    events = events.filter(e => splash(e,g.time-e.start));
    minimap = brawl ? radar(c,g,p,cx,cz,halfX,halfY/tilt,w,h) : null;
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
  function halo(u,color,r) {
    c.save();
    c.beginPath();
    c.ellipse(X(u.x),Y(u.z,.35),scale*r,scale*r*tilt,0,0,tau);
    c.lineWidth = Math.max(2,scale*.10);
    c.strokeStyle = color;
    c.fillStyle = color+'33';
    c.fill();
    c.stroke();
    c.restore();
  }
  // A pennant for the push and a shield for the guard. The same sign on the
  // objective and each responding driver makes the order legible at a glance.
  function badge(x,y,order,size) {
    const attack = order==='attack';
    c.save();
    c.translate(x,y);
    c.scale(size,size);
    c.beginPath();
    c.moveTo(-.5,-.52);
    c.lineTo(.5,-.52);
    c.lineTo(.5,.23);
    if (attack) {
      c.lineTo(.5,.56);
      c.lineTo(0,.38);
      c.lineTo(-.5,.56);
    } else {
      c.quadraticCurveTo(.46,.44,0,.61);
      c.quadraticCurveTo(-.46,.44,-.5,.23);
    }
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = .14;
    c.strokeStyle = '#fff8cf';
    c.stroke();
    c.fillStyle = attack ? '#b45116' : '#504184';
    c.fill();
    c.restore();
    c.save();
    c.font = '900 '+Math.round(size*.73)+'px Microsoft YaHei,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff6cc';
    c.fillText(attack?'攻':'守',x,y-size*.035);
    c.restore();
  }
  function fortTag(f,order) {
    const x = X(f.x), y = Y(f.z), width = scale*2.7;
    if (x < 0 || x > w) {
      const sx = clamp(x,18,w-18), sy = clamp(y,25,h-25);
      if (order) return badge(sx,sy,order,23);
      disk(sx,sy,15,'#fff9da');
      disk(sx,sy,13,colors[f.team]);
      c.font = 'bold 15px Microsoft YaHei,sans-serif';
      c.fillStyle = '#fff9da';
      c.textAlign = 'center';
      c.fillText('堡',sx,sy+5);
      return;
    }
    const by = Math.max(8,y-scale*4.02), bh = Math.max(4,scale*.19);
    c.fillStyle = '#fff7c8';
    c.beginPath();
    c.roundRect(x-width/2-2,by-2,width+4,bh+4,5);
    c.fill();
    c.fillStyle = '#704531';
    c.fillRect(x-width/2,by,width,bh);
    c.fillStyle = f.hit>.13 ? '#ffdc68' : colors[f.team];
    c.fillRect(x-width/2,by,width*f.hp/f.maxHp,bh);
    c.fillStyle = '#fff9dc';
    for (let i=1;i<=3;i++) c.fillRect(x-width/2+width*i/4,by,1,bh);
    if (order) {
      const size = clamp(scale*.69,19,30);
      const inward = x < w/2 ? 1 : -1;
      badge(x+inward*(width/2+size*.7),Math.max(size*.7,by+bh/2),order,size);
    }
  }
  function tags(u,active,task,watch) {
    if (u.shield) halo(u,'#9df8ff',1.81+.065*Math.sin(clock*9));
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
    if (u.boost && !u.drift && !u.leap) {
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
    const by = Math.max(14,Y(u.z,riders[u.id].root.position.y) - scale*(u.team==='rabbit'?2.22:1.93));
    c.fillStyle = active ? '#ffdb4a' : '#fff4cd';
    c.beginPath();
    c.roundRect(x-width/2-2,by-2,width+4,height+4,height);
    c.fill();
    c.fillStyle = '#64382b';
    c.fillRect(x-width/2,by,width,height);
    c.fillStyle = u.hit > .13 ? '#fff' : color;
    c.fillRect(x-width/2,by,width*u.hp/u.maxHp,height);
    if (active) {
      c.font = '900 '+Math.round(.41*size)+'px Microsoft YaHei,sans-serif';
      c.fillStyle = '#693a21';
      c.strokeStyle = '#fff1af';
      c.lineWidth = 3.5;
      c.textAlign = 'center';
      c.strokeText(watch?'观战':'你',x,by-7);
      c.fillText(watch?'观战':'你',x,by-7);
    } else if (task==='attack' || task==='defend' || task==='runner' || task==='support') {
      const side = x < width/2+30 ? 1 : -1;
      const duty=task==='runner' || task==='support';
      const mark = duty ? clamp(size*.54,18,25) : clamp(size*.49,15,22);
      const bx=x+side*(width/2+.78*mark), byMid=by+height/2;
      if (duty) dutyBadge(c,bx,byMid,task,mark);
      else badge(bx,byMid,task,mark);
    }
  }
  function orb(b) {
    const x = X(b.x), y = Y(b.z,orbHeight), r = Math.max(5,.24*scale);
    const color = b.echo ? '#139fad' : b.powered ? packTypes.power.color : colors[b.team];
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
    disk(x,y,r*1.14,b.echo?'#abfff3':'#fff5b5');
    disk(x,y,r,color);
    disk(x-r*.17,y-r*.21,r*.48,'#fffbe6');
  }
  function splash(e,age) {
    const big = e.type === 'out' || e.type === 'collapse', hit = e.type === 'hit' || e.type === 'impact';
    const spirit = e.type === 'echo' || e.type === 'fade';
    const block = e.type==='block';
    const t = age / (big ? .86 : hit ? .56 : spirit || block ? .46 : .25);
    if (t >= 1) return false;
    const x = X(e.x), y = Y(e.z,e.type==='impact' ? 3.4 : (block ? .5 : 1.2)+e.lift);
    const mint = spirit || e.echo;
    const color = mint ? '#25c9d7' : colors[e.team];
    c.save();
    c.globalAlpha = 1-t*t;
    if (block) for (let i=0;i<12;i++) {
      const a = i*tau/12, r = scale*(1.9+Math.sqrt(t)*(1+i%3*.38));
      fleck(c,'bear',x+r*Math.cos(a),y+r*.74*Math.sin(a),scale*(.26-.18*t),a+t*4);
    }
    else for (let i=0;i<(big?19:7);i++) {
      const a = i*2.4, r = Math.sqrt(t)*(1+i%4*.32)*scale*(big?1.45:.67);
      const xx = x+Math.cos(a)*r, yy = y+Math.sin(a)*r-4*t*(1-t)*scale*.64;
      if (big && e.brawl && i%2) fleck(c,e.team,xx,yy,scale*.3*(1-t*.68),a+t*5);
      else disk(xx,yy,scale*(big?.22:.09)*(1-t*.68),[color,'#fff7dc',mint?'#89ffec':'#ffcf36'][i%3]);
    }
    if (hit) {
      c.font = '900 '+Math.max(14,scale*.53)+'px Arial';
      c.lineWidth = 3;
      c.textAlign = 'center';
      c.fillStyle = '#fff8d8';
      c.strokeStyle = mint ? '#096071' : '#793325';
      const tx = x+e.lane*Math.max(28,scale), ty = y-scale*(1+1.5*t);
      c.strokeText('−'+e.damage,tx,ty);
      c.fillText('−'+e.damage,tx,ty);
    }
    c.restore();
    return true;
  }

  // Read the drawn fan's central vertex in world space, independently of
  // the simulation angle. Only the optional inspection API calls this.
  function renderedBeam() {
    const beam=island?.root.getObjectByName('lighthouse-capture')?.getObjectByName('lighthouse-beam');
    if (!beam) return null;
    for (let p=beam;p;p=p.parent) if (!p.visible) return null;
    const fan=beam.geometry;
    const ray=new THREE.Vector3().fromBufferAttribute(fan.attributes.position,fan.parameters.thetaSegments/2);
    ray.transformDirection(beam.matrixWorld);
    return Math.atan2(ray.z,ray.x);
  }

  return {
    info(g) {
      // Inspect the rendered mesh's local +X axis, independently of simulation aim.
      const world = g && riders[g.active].root.getObjectByName('bubble-wand').matrixWorld.elements;
      const pennant=riders.filter(r=>r.root.visible).map(r=>r.root.getObjectByName('cup-flag')).find(f=>f?.visible);
      const sky=scene.getObjectByName('island-weather');
      const packs=scene.getObjectByName('skill-packs');
      const renderedPacks=[];
      packs?.traverseVisible(o=>{
        if (o.name.startsWith('pack-') && Number.isInteger(o.userData.id)) renderedPacks.push(o.userData.id);
      });
      return {gpu,draws:renderer.info.render.calls,renderedEcho:echoes[0].visible,renderedMap:island?.id,
        sunColor:sun.color.getHex(),renderedWeather:sky.visible ? sky.children.filter(m=>m.visible).map(m=>m.name) : [],
        renderedFlag:pennant?.userData.type??null,
        renderedPacks,
        renderedEchoes:echoes.filter(e=>e.visible).length,renderedBeam:renderedBeam(),
        renderedDecks:g?.ferry && [0,1,2,3].filter(i=>island.root.getObjectByName('ferry-deck-'+i)?.visible),
        minimap:minimap && {...minimap},camera:g && {cx,cz,scale},
        renderedAim:world && Math.atan2(world[2],world[0])};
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
      if (!['hit','out','pop','impact','collapse','echo','fade','block'].includes(type)) return;
      const event = {type,x:u.x,z:u.z,team:u.team,start:g.time,echo:u.echo,brawl:g.mode==='brawl',lift:u.lift || 0};
      if (type==='hit' || type==='impact') {
        event.damage = u.lastDamage ?? damage;
        event.echo = u.lastEcho;
        // Shots can land on the same tick. Reserve a separate lane until
        // the previous number has risen by roughly its own height.
        event.target = u;
        event.lane = [0,-1,1,-2,2].find(n => !events.some(e =>
          e.target===u && e.lane===n && g.time-e.start<.23)) ?? 0;
      }
      events.push(event);
    },
    draw(g,team,mode,dt,point,mapId,model,flag) {
      clock += dt;
      c.clearRect(0,0,w,h);
      visit(mapId);
      atmosphere(g);
      drawPacks(g);
      island.animate(clock,!g,g);
      if (g) field(g,dt,point,flag);
      else title(team,mode,dt,model,flag);
    },
  };
}
