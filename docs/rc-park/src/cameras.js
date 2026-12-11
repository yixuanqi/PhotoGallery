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

export function createCameras(pc, parent, canvas, requestRender) {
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

  let active = config.selected;
  let enabled = true;
  let fixedTarget = config.target;
  let yaw;
  let pitch = ORBIT.pitch;
  let distance = ORBIT.distance;
  let drag = null;
  const target = new pc.Vec3();

  function placeOrbit() {
    const horizontal = distance * Math.cos(pitch);
    orbit.setPosition(target.x + horizontal * Math.sin(yaw),
      target.y + distance * Math.sin(pitch), target.z + horizontal * Math.cos(yaw));
    orbit.lookAt(target);
  }

  function follow(pose) {
    if (active !== 'orbit') return;
    target.set(pose.x, pose.y + ORBIT.targetHeight, pose.z);
    yaw ??= pose.heading * Math.PI / 180 + 0.75;
    placeOrbit();
  }

  function finishDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    canvas.classList.remove('orbit-dragging');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!enabled || active !== 'orbit' || drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('orbit-dragging');
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    yaw = (yaw - dx * ORBIT.dragSpeed) % (2 * Math.PI);
    pitch = pc.math.clamp(pitch + dy * ORBIT.dragSpeed, ORBIT.minPitch, ORBIT.maxPitch);
    drag.x = event.clientX;
    drag.y = event.clientY;
    placeOrbit();
    requestRender();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (event.pointerId === drag?.id) finishDrag();
    });
  }
  canvas.addEventListener('wheel', event => {
    if (!enabled || active !== 'orbit' || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const { deltaMode, deltaY } = event;
    const units = deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
    distance = pc.math.clamp(distance * Math.exp(deltaY * units * ORBIT.wheelSpeed),
      ORBIT.minDistance, ORBIT.maxDistance);
    placeOrbit();
    requestRender();
  }, { passive: false });

  return {
    setEnabled(next) {
      enabled = next;
      if (!enabled) finishDrag();
      cameras[active].enabled = enabled;
      canvas.toggleAttribute('data-orbit', enabled && active === 'orbit');
    },
    configureField(view, sky = [0.57, 0.70, 0.85]) {
      fixedTarget = view?.target ?? config.target;
      const aim = new pc.Vec3(...fixedTarget);
      for (const [id, entity] of Object.entries(cameras)) {
        entity.camera.clearColor = new pc.Color(...sky);
        if (id === 'orbit') continue;
        entity.setPosition(...(view?.position ?? config.position));
        entity.lookAt(aim);
      }
    },
    select(id, pose) {
      const camera = cameras[id];
      if (!camera) throw new Error(`Unknown camera ${id}`);
      if (active === id) return;
      finishDrag();
      cameras[active].enabled = false;
      camera.enabled = enabled;
      active = id;
      canvas.toggleAttribute('data-orbit', enabled && id === 'orbit');
      follow(pose);
    },
    follow,
    getShot() {
      const entity = cameras[active];
      const camera = entity.camera;
      return { position: entity.getPosition().clone(), rotation: entity.getRotation().clone(),
        target: active === 'orbit' ? target.clone() : new pc.Vec3(...fixedTarget), color: camera.clearColor.clone(),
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
        target: active === 'orbit' ? [target.x, target.y, target.z] : [...fixedTarget],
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
