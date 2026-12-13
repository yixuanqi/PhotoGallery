import { sampleTrace, validTrace } from './record.js';

// The only clock is the player's simulation time since GO. Camera frames,
// hiding, and seeking backwards never advance an independent playhead.
export function createPlayback() {
  const scratch = new Float32Array(35);
  let trace = null;
  return {
    setTrace(next) { trace = validTrace(next) ? next : null; },
    get available() { return trace !== null; },
    get duration() { return trace?.duration ?? null; },
    // The returned buffer is borrowed until the next query.
    at(seconds) { return trace ? sampleTrace(trace, seconds, scratch) : null; }
  };
}

function smooth(a, b, value) {
  const f = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

// This is just the ghost's own opacity. Never add it to the rig's raycasts,
// modify the lens, or push either car apart. Measurements below are in metres.
export function ghostOpacity(pose, car, shot, remaining) {
  const dx = pose[0] - car.x, dy = pose[1] - car.y, dz = pose[2] - car.z;
  const distance = Math.hypot(dx, dy, dz);
  let clearance = distance;
  if (shot?.position) {
    const p = shot.position;
    const x = p.x - car.x, y = p.y - car.y - .065, z = p.z - car.z;
    const d2 = x*x + y*y + z*z;
    const t = d2 ? Math.min(1, Math.max(0, (dx*x + dy*y + dz*z)/d2)) : 0;
    clearance = Math.hypot(dx-t*x, dy-t*y, dz-t*z);
  }
  return .57 * Math.min(smooth(.18,.54,distance), smooth(.18,.38,clearance), smooth(0,.2,remaining));
}

// Share geometry only. Cloning the chassis would duplicate the Ammo compound
// and cloning the render components would couple both cars' materials.
function makeVisual(pc, app, vehicle) {
  const sources = ['Songxi 01', 'WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']
    .map(name=>vehicle.findByName(name)?.render?.meshInstances);
  if (sources.some(instances=>!instances?.length)) return null;
  const root = new pc.Entity('Rally ghost',app);
  root.enabled = false;
  function tint(shell) {
    const paint = new pc.StandardMaterial();
    if (shell) {
      // Map the bright red panels to ice blue while retaining the original
      // glazing, number and stripe values in the shared vertex-color mesh.
      paint.diffuseVertexColor = true;
      paint.diffuseVertexColorChannel = 'brr';
      paint.diffuse.set(.86,.93,1);
      paint.emissive.set(.015,.30,.54);
    } else {
      paint.diffuse.set(.07,.33,.49);
      paint.emissive.set(.01,.09,.16);
    }
    paint.gloss = .15;
    paint.blendType = pc.BLEND_NORMAL;
    paint.depthWrite = false;
    paint.update();
    return paint;
  }
  const shell = tint(true), tire = tint(false);
  const parts = ['body','FL','FR','RL','RR'].map((name,i)=>{
    const node = new pc.Entity('Ghost '+name,app);
    root.addChild(node);
    const meshInstances = sources[i].map(m=>new pc.MeshInstance(m.mesh,i?tire:shell,node));
    node.addComponent('render',{meshInstances,castShadows:false,receiveShadows:false});
    return node;
  });
  app.root.addChild(root);
  return {
    draw(pose,opacity) {
      if (pose) for (let j=0;j<parts.length;j++) {
        const i=j*7, part=parts[j];
        part.setPosition(pose[i],pose[i+1],pose[i+2]);
        part.setRotation(pose[i+3],pose[i+4],pose[i+5],pose[i+6]);
      }
      // A StandardMaterial property change alone leaves the GPU uniform at
      // its first visible value when the cars separate slowly at the start.
      if (shell.opacity !== opacity) {
        shell.opacity = tire.opacity = opacity;
        shell.update();
        tire.update();
      }
      root.enabled = opacity>0;
    },
    destroy() {
      root.destroy();
      shell.destroy();
      tire.destroy();
    }
  };
}

export function createGhost(pc, app, vehicle) {
  const player = createPlayback();
  let visual = null, trace = null, pose = null, seconds = null;
  let enabled = true, opacity = 0;

  function setTrace(next) {
    if (trace === next) return;
    player.setTrace(next);
    if (player.available) {
      visual ??= makeVisual(pc,app,vehicle);
      if (!visual) player.setTrace(null);
    } else {
      visual?.destroy();
      visual = null;
    }
    trace = player.available ? next : null;
    update(null,null,enabled);
  }
  function update(time, car, show=true, shot) {
    enabled = Boolean(show);
    pose = player.at(time);
    seconds = pose ? time : null;
    opacity = pose && enabled ? ghostOpacity(pose,car,shot,player.duration-time) : 0;
    visual?.draw(pose,opacity);
  }
  function getState() {
    return { available:player.available, enabled, visible:opacity>0, seconds, opacity,
      nodes:visual?1:0, pose:pose?Array.from(pose):null };
  }
  return { setTrace,update,getState,destroy:()=>setTrace(null) };
}
