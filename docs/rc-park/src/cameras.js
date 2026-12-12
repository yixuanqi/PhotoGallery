import { createChaseRig } from './rally/chase.js';
import { createChaseVisibility } from './rally/chase-visibility.js';

export const CAMERA_CONFIG = Object.freeze({
  selected: 'B',
  position: [0, 1.6, -8],
  target: [0, 0, 2.6],
  ratio: [16, 9],
  candidates: { A: 46, B: 38 }
});

const ORBIT = {
  fov: 44,
  distance: 1.12,
  minDistance: 0.52,
  maxDistance: 8,
  pitch: 0.34,
  minPitch: 0.18,
  maxPitch: 1.38,
  targetHeight: 0.05,
  dragSpeed: 0.008,
  wheelSpeed: 0.0015
};

// Metres in world space. The operator follows the truck's location, never its yaw.
const WALK = { x: -.61, z: 2.06, height: .84, horizontalLag: .13, verticalLag: .084, aimLag: .055 };

function createSightProbe(pc, physics, eye) {
  const probes = Array.from({ length: 6 }, () => new pc.Vec3());
  const lowerEdge = new pc.Vec3();
  const predicted = new pc.Vec3();
  const blockers = {
    filterCollisionMask: pc.BODYGROUP_STATIC,
    filterCallback: entity => entity?.name === 'Songxi driveable terrain' || entity?.tags.has('hard-obstacle')
  };
  const walls = {
    filterCollisionMask: pc.BODYGROUP_STATIC,
    filterCallback: entity => entity?.tags.has('hard-obstacle')
  };
  // Check the cab and both axles. Mirror the two front hubs across the body
  // for rear sight points, lifting each above the local slope.
  function sightPoints({ x, y, z, frontWheels }, heightAt) {
    probes[0].set(x, y + .06, z);
    probes[1].set(x, y + .15, z);
    for (let index = 0; index < 2; index++) {
      const wheel = frontWheels[index];
      const rearX = 2 * x - wheel.x, rearZ = 2 * z - wheel.z;
      probes[2 + index].set(wheel.x, Math.max(wheel.y + .02, heightAt(wheel.x, wheel.z) + .04), wheel.z);
      probes[4 + index].set(rearX, Math.max(2 * y - wheel.y + .02, heightAt(rearX, rearZ) + .04), rearZ);
    }
  }

  function clearFraction(offset) {
    let fraction = 1;
    // A low rail can cover the tyre contact patch even with clear hub rays.
    lowerEdge.copy(eye);
    lowerEdge.y -= .18;
    for (let i = 0; i < probes.length; i++) {
      const from = offset ? predicted.add2(probes[i], offset) : probes[i];
      const end = i < 2 ? eye : lowerEdge;
      const hit = physics.raycastFirst(from, end, offset ? walls : blockers);
      if (hit) fraction = Math.min(fraction, (from.distance(hit.point) - .11) / from.distance(end));
    }
    return Math.max(0, fraction);
  }
  return { sightPoints, clearFraction };
}

function createWalkingRig(pc, physics, lens, target) {
  const ideal = new pc.Vec3();
  const lag = new pc.Vec3();
  const previous = new pc.Vec3();
  const eye = new pc.Vec3();
  const ahead = new pc.Vec3();
  const { sightPoints, clearFraction } = createSightProbe(pc, physics, eye);
  let ready = false;
  let reach = 1;
  let anticipated = 1;
  let hold = 0;

  function update(pose, dt, heightAt) {
    const { x, y, z } = pose;
    const reset = !ready || dt <= 0 || Math.hypot(x - previous.x, y - previous.y, z - previous.z) > .6;
    previous.set(x,y,z);
    ready = true;
    const blend = seconds => reset ? 1 : -Math.expm1(-dt / seconds);
    const horizontal = blend(WALK.horizontalLag);
    ideal.x += (x + WALK.x - ideal.x) * horizontal;
    ideal.z += (z + WALK.z - ideal.z) * horizontal;
    const desiredY = Math.max(heightAt(ideal.x, ideal.z) + .85, y + WALK.height);
    ideal.y += (desiredY - ideal.y) * blend(WALK.verticalLag);
    lag.lerp(lag, previous, blend(WALK.aimLag));
    sightPoints(pose, heightAt);

    // Retract immediately before a wall and ease back out. Keep height as
    // the boom shortens so the truck remains framed when passing a railing.
    let recovery = reset ? 1 : Math.min(1, reach + dt * 1.1);
    // Anticipate side-on crossings, e.g. entering a bridge beside a railing.
    // A small preview along the actual direction of travel eases the camera
    // in before the railing can force a one-frame jump.
    hold = reset ? 0 : Math.max(0, hold - dt);
    if (!hold) anticipated = 1;
    if (!reset && pose.planarSpeed > .1) {
      ahead.sub2(previous,lag).mulScalar(.48 / WALK.aimLag);
      eye.add2(ideal,ahead);
      const limit = clearFraction(ahead);
      if (limit < 1) {
        // Hold through thin objects. The preview ray leaves a post before
        // the observer reaches it, so recovering immediately would hit twice.
        anticipated = Math.min(anticipated, Math.max(.035, limit - .05));
        hold = .48;
      }
    }
    if (anticipated < recovery) recovery = Math.max(anticipated, reach - dt * 2.6);
    reach = 1;
    let ceiling = Infinity;
    for (let pass = 0; pass < 5; pass++) {
      eye.x = x + (ideal.x - x) * reach;
      eye.z = z + (ideal.z - z) * reach;
      eye.y = Math.max(heightAt(eye.x, eye.z) + .12,
        Math.min(ceiling, y + 1.03 + (ideal.y - y - 1.03) * reach));
      const fraction = clearFraction();
      if (fraction === 1 && reach <= recovery) break;
      // A low overhang may also obstruct the retracted, near-vertical view.
      if (reach < .12) ceiling = Math.max(y + .32, y + .06 + (eye.y - y - .06) * fraction);
      reach = Math.max(.035, Math.min(recovery, reach * fraction));
    }
    target.set(x + (x - lag.x) * 3.1 * reach, y + .205 * reach, z + (z - lag.z) * 3.1 * reach);
    lens.setPosition(eye);
    lens.lookAt(target);
  }
  return { update, reset() { ready = false; } };
}

export function createCameras(pc, parent, canvas, requestRender, physics) {
  const config = CAMERA_CONFIG;
  const group = new pc.Entity('Fixed operator cameras');
  parent.addChild(group);

  const cameras = Object.fromEntries(Object.entries(config.candidates).map(([id, fov]) => {
    const camera = new pc.Entity(`Sideline ${id}`);
    group.addChild(camera);
    camera.setPosition(...config.position);
    camera.lookAt(new pc.Vec3(...config.target));
    camera.addComponent('camera', {
      fov, horizontalFov: false, nearClip: 0.065, farClip: 120,
      clearColor: new pc.Color(0.57, 0.70, 0.85)
    });
    camera.enabled = id === config.selected;
    return [id, camera];
  }));
  const orbit = new pc.Entity('Free orbit camera');
  parent.addChild(orbit);
  orbit.addComponent('camera', {
    fov: ORBIT.fov, horizontalFov: false, nearClip: 0.035, farClip: 120,
    clearColor: new pc.Color(0.57, 0.70, 0.85)
  });
  orbit.enabled = false;
  cameras.orbit = orbit;
  const walk = new pc.Entity('Walking observer');
  parent.addChild(walk);
  walk.addComponent('camera', {
    fov: 38, horizontalFov: false, nearClip: .035, farClip: 120,
    clearColor: new pc.Color(.57, .70, .85)
  });
  walk.enabled = false;
  cameras.walk = walk;

  let active = config.selected;
  let enabled = true;
  let inputEnabled = true;
  let fixedTarget = config.target;
  let yaw;
  let pitch = ORBIT.pitch;
  let distance = ORBIT.distance;
  let drag = null;
  let elevation;
  let exploration = false;
  let safeDistance = distance;
  const eye = new pc.Vec3();
  const forward = new pc.Vec3();
  const aim = new pc.Vec3();
  const target = new pc.Vec3();
  const rig = createWalkingRig(pc, physics, walk, target);
  let chase, fades;
  const interactive = () => active === 'orbit' || active === 'chase';
  const tracking = () => interactive() || active === 'walk';

  function createChaseCamera() {
    const lens = new pc.Entity('Rally chase');
    lens.enabled = false;
    parent.addChild(lens);
    lens.addComponent('camera', {
      horizontalFov: false, nearClip: .035, farClip: 120, clearColor: orbit.camera.clearColor.clone()
    });
    const boom = new pc.Vec3();
    chase = createChaseRig(lens, target, boom, createChaseVisibility(lens.camera, fades));
    cameras.chase = lens;
  }

  // Keep a fixed operator position in exploration. Pan toward the car, never steer for the driver.
  function relocate(pose) {
    if (!elevation || !exploration) return;
    const angle = pose.heading * Math.PI / 180;
    for (const offset of [0, .7, -.7, 1.55, -1.55, Math.PI]) {
      const x = pose.x - 3.35 * Math.sin(angle + offset);
      const z = pose.z - 3.35 * Math.cos(angle + offset);
      eye.set(x,elevation(x,z)+1.50,z);
      if (Math.abs(x)<47.85 && Math.abs(z)<35.85 && !obstruction(pose,eye,true)) break;
    }
    for (const id of ['A','B']) cameras[id].setPosition(eye);
    follow(pose, 0);
  }

  function obstruction(origin, endpoint, includeTerrain = false) {
    aim.set(origin.x,origin.y+.09,origin.z);
    return physics.raycastFirst(aim,endpoint,{
      filterCallback: entity => entity?.tags.has('hard-obstacle') ||
        (includeTerrain && entity?.name === 'Songxi driveable terrain')
    });
  }
  function placeOrbit() {
    const horizontal = distance * Math.cos(pitch);
    eye.set(target.x + horizontal * Math.sin(yaw),
      target.y + distance * Math.sin(pitch), target.z + horizontal * Math.cos(yaw));
    if (elevation) {
      forward.sub2(eye,target).normalize();
      let limit = distance;
      const hit = obstruction(target,eye);
      if (hit) limit = Math.min(limit, hit.point.distance(target)-.10);
      for (let d=.26; d<=limit+.06; d+=.06) {
        const x=target.x+forward.x*d, z=target.z+forward.z*d;
        if (elevation(x,z)+.095 > target.y+forward.y*d) { limit=d-.06; break; }
      }
      safeDistance = Math.max(.4, Math.min(limit, safeDistance+.046));
      eye.copy(target).addScaled(forward,safeDistance);
      eye.y = Math.max(eye.y,elevation(eye.x,eye.z)+.12);
    }
    orbit.setPosition(eye);
    orbit.lookAt(target);
  }

  function follow(pose, dt = 1 / 60, actionView) {
    if (active === 'chase') {
      chase.update(pose, dt, elevation, Boolean(drag), actionView);
      return;
    }
    if (active === 'walk') {
      if (exploration && elevation) rig.update(pose, dt, elevation);
      return;
    }
    if (active !== 'orbit') {
      if (exploration) {
        const station = cameras[active];
        const p = station.getPosition();
        const d = Math.hypot(p.x-pose.x,p.z-pose.z);
        if (d < .05) return;
        const lift = Math.min(.76, d * .217);
        fixedTarget = [pose.x,pose.y+lift,pose.z];
        station.lookAt(aim.set(...fixedTarget));
      }
      return;
    }
    target.set(pose.x, pose.y + ORBIT.targetHeight, pose.z);
    yaw ??= pose.heading * Math.PI / 180 + (elevation ? Math.PI : .75);
    placeOrbit();
  }

  function finishDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    canvas.classList.remove('orbit-dragging');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  window.addEventListener('blur', finishDrag);
  canvas.addEventListener('pointerdown', event => {
    if (!inputEnabled || !enabled || !interactive() || drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('orbit-dragging');
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = (event.clientX - drag.x) * ORBIT.dragSpeed;
    const dy = (event.clientY - drag.y) * ORBIT.dragSpeed;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (active === 'chase') chase.rotate(-dx, dy);
    else {
      yaw = (yaw - dx) % (2 * Math.PI);
      pitch = pc.math.clamp(pitch + dy, ORBIT.minPitch, ORBIT.maxPitch);
      placeOrbit();
    }
    requestRender();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (event.pointerId === drag?.id) finishDrag();
    });
  }
  canvas.addEventListener('wheel', event => {
    if (!inputEnabled || !enabled || !interactive() || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const { deltaMode, deltaY } = event;
    const units = deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
    const scale = Math.exp(deltaY * units * ORBIT.wheelSpeed);
    if (active === 'chase') chase.zoom(scale);
    else {
      distance = pc.math.clamp(distance * scale, ORBIT.minDistance, ORBIT.maxDistance);
      placeOrbit();
    }
    requestRender();
  }, { passive: false });

  return {
    setInputEnabled(next) {
      inputEnabled = next;
      if (!next) finishDrag();
      canvas.toggleAttribute('data-orbit', inputEnabled && enabled && interactive());
    },
    setEnabled(next) {
      enabled = next;
      if (!enabled) finishDrag();
      cameras[active].enabled = enabled;
      canvas.toggleAttribute('data-orbit', inputEnabled && enabled && interactive());
    },
    // This is a user-selected starting view. No scripted motion after setup.
    inspectRightSide(pose) {
      if (!exploration || active !== 'orbit') return;
      yaw = pose.heading * Math.PI / 180 - Math.PI / 2 + .12;
      pitch = .215;
      safeDistance = distance = .68;
      follow(pose,0);
    },
    relocate,
    station() {
      const p = cameras.B.getPosition();
      return [p.x,p.y,p.z];
    },
    restoreStation(position,pose) {
      if (!exploration || !Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) return false;
      const [x,y,z] = position;
      if (Math.abs(x)>48 || Math.abs(z)>36 || y<elevation(x,z)+.2 || y>8 || Math.hypot(x-pose.x,z-pose.z)>14) return false;
      eye.set(x,y,z);
      if (obstruction(pose,eye,true)) return false;
      for (const id of ['A','B']) cameras[id].setPosition(eye);
      follow(pose, 0);
      return true;
    },
    needsNewStand(pose) {
      if (!exploration || tracking()) return false;
      const p=cameras[active].getPosition();
      return Math.hypot(pose.x-p.x,pose.z-p.z)>13 || Boolean(obstruction(pose,p,true));
    },
    configureField(view, sky = [0.57, 0.70, 0.85], ground = null, followFromStand = Boolean(ground), chaseFades = null) {
      if (ground !== elevation) {
        distance = ground ? 2.55 : ORBIT.distance;
        pitch = ground ? .32 : ORBIT.pitch;
        safeDistance = distance;
        yaw = undefined;
      }
      elevation = ground;
      fades = chaseFades;
      exploration = followFromStand;
      rig.reset();
      fixedTarget = view?.target ?? config.target;
      const aim = new pc.Vec3(...fixedTarget);
      for (const [id, entity] of Object.entries(cameras)) {
        entity.camera.clearColor = new pc.Color(...sky);
        if (id === 'orbit' || id === 'walk' || id === 'chase') continue;
        entity.setPosition(...(view?.position ?? config.position));
        entity.lookAt(aim);
      }
    },
    select(id, pose) {
      if (id === 'chase' && (!elevation || exploration)) return;
      if (id === 'chase' && !chase) createChaseCamera();
      const camera = cameras[id];
      if (!camera) throw new Error(`Unknown camera ${id}`);
      if (id === 'walk' && !(exploration && elevation)) return;
      if (active === id) return;
      finishDrag();
      cameras[active].enabled = false;
      camera.enabled = enabled;
      active = id;
      canvas.toggleAttribute('data-orbit', inputEnabled && enabled && interactive());
      follow(pose, 0);
    },
    resetChase(pose,actionView) {
      if (active !== 'chase') return;
      finishDrag();
      follow(pose, 0, actionView);
      requestRender();
    },
    follow,
    getShot() {
      const entity = cameras[active];
      const camera = entity.camera;
      return { position: entity.getPosition().clone(), rotation: entity.getRotation().clone(),
        target: tracking() ? target.clone() : new pc.Vec3(...fixedTarget), color: camera.clearColor.clone(),
        fov: camera.fov, nearClip: camera.nearClip, farClip: camera.farClip, width: camera.rect.z };
    },
    getState() {
      const current = cameras[active];
      const nodes = [];
      for (let node = current; node; node = node.parent) nodes.unshift(node.name);
      const position = current.getPosition();
      const { x, y, z, w } = current.getRotation();
      return {
        id: active, path: nodes.join('/'), position: [position.x, position.y, position.z],
        target: tracking() ? [target.x, target.y, target.z] : [...fixedTarget],
        ...(active === 'chase' && { chase: chase.getState() }),
        rotation: [x, y, z, w], fov: current.camera.fov, fovAxis: 'vertical', ratio: [...config.ratio],
        canvas: [canvas.width, canvas.height]
      };
    },
    project(point) {
      const onScreen = cameras[active].camera.worldToScreen(new pc.Vec3(...point));
      return [onScreen.x, onScreen.y];
    }
  };
}
