import { createGarageFloor } from './garage-floor.js';

const views = {
  car: { target: [0, 0.13, 0.02], yaw: 0.65, pitch: 0.29, distance: 1.16 },
  tires: { target: [0.11, 0.089, 0.132], yaw: 1.14, pitch: 0.19, distance: 0.47 },
  suspension: { target: [0.102, 0.084, 0.13], yaw: 0.63, pitch: 0.16, distance: 0.46 },
  battery: { target: [0, 0.155, -0.135], yaw: 2.49, pitch: 0.66, distance: 0.59 },
};
const pressDuration = 0.36;
const recoveryDuration = 1.08;
const pressForceNewtons = 18;

export function createGarageScene(pc, app, parent, canvas, workbench, vehicle, requestRender) {
  const root = new pc.Entity('Workshop');
  root.enabled = false;
  parent.addChild(root);
  const deck = new pc.Entity('Inspection lift');
  const room = new pc.Entity('Workshop walls and tools');
  root.addChild(deck);
  root.addChild(room);
  const floor = createGarageFloor(pc, app, deck);
  const paints = new Map();
  function paint(hex) {
    if (paints.has(hex)) return paints.get(hex);
    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color().fromString(hex);
    material.gloss = 0.15;
    material.update();
    paints.set(hex, material);
    return material;
  }

  function box(name, position, size, hex, castShadows = true) {
    const part = new pc.Entity(name);
    part.setLocalPosition(...position);
    part.setLocalScale(...size);
    part.addComponent('render', { type: 'box', material: paint(hex), castShadows });
    room.addChild(part);
    return part;
  }
  const slab = new pc.Entity('Workshop rigid level slab');
  slab.setLocalPosition(0, -0.10, 0);
  root.addChild(slab);
  slab.addComponent('collision', { type: 'box', halfExtents: new pc.Vec3(2.6, 0.10, 2.6) });
  slab.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
  slab.enabled = false;
  for (const sign of [-1, 1]) {
    box('Back wall post', [sign * 2.32, 0.84, -1.93], [0.13, 1.68, 0.18], '#364a45');
  }
  box('Workshop back wall', [0, 1, -2.24], [5.1, 2.0, 0.16], '#405553');
  box('Side wall', [-2.48, 1.0, -0.17], [0.12, 2.0, 4.2], '#4c605d');
  box('Work board', [0.18, 0.98, -2.12], [2.62, 0.73, 0.08], '#8f866d');
  for (const x of [-1.7, -0.85, 0, 0.85, 1.7]) {
    box('Board division', [x, 0.99, -2.07], [0.009, 0.66, 0.009], '#776f58', false);
  }
  box('Workbench top', [0.23, 0.59, -1.87], [2.98, 0.07, 0.47], '#ba9a76');
  box('Workbench cabinet', [0.92, 0.28, -1.92], [1.38, 0.55, 0.39], '#536d65');
  box('Workbench support', [-0.99, 0.25, -1.87], [0.11, 0.53, 0.27], '#3c4e47');
  for (let index = 0; index < 3; index++) {
    const y = 0.13 + index * 0.14;
    box('Drawer front', [0.93, y, -1.71], [1.31, 0.114, 0.025], '#789083');
    box('Drawer handle', [0.93, y, -1.687], [0.20, 0.016, 0.029], '#dfba83');
  }
  for (let index = 0; index < 6; index++) {
    box('Bench tool', [-0.8 + 0.23 * index, 0.98 + 0.05 * (index % 2), -2.05],
      [0.034, 0.22 + 0.025 * index, 0.027], index % 2 ? '#b6bfb4' : '#5c675e');
  }
  box('Tool case', [-0.68, 0.68, -1.89], [0.40, 0.12, 0.25], '#af714f');
  box('Wall light', [0, 1.53, -2.08], [2.48, 0.058, 0.11], '#e2cf9c', false);

  const camera = new pc.Entity('Garage inspection camera');
  camera.addComponent('camera', { fov: 38, nearClip: 0.024, farClip: 25,
    clearColor: new pc.Color(0.34, 0.43, 0.42) });
  root.addChild(camera);
  const lamp = new pc.Entity('Garage fill');
  lamp.addComponent('light', { type: 'omni', intensity: 0.76, range: 3.2,
    color: new pc.Color(1, 0.87, 0.71) });
  lamp.setPosition(-0.8, 1.42, 0.2);
  root.addChild(lamp);

  const indoorColor = new pc.Color(0.34, 0.43, 0.42);
  let active = false;
  let focus = 'car';
  let yaw, pitch, distance;
  let focusMove = null;
  const focusTarget = new pc.Vec3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let drag = null;
  let remainingPress = 0;
  let remainingRecovery = 0;
  let bayOpen = false;
  const aim = new pc.Vec3();
  const shotPosition = new pc.Vec3();
  const shotRotation = new pc.Quat();
  const look = new pc.Mat4();

  function inspectionShot() {
    const { x, y, z } = focusTarget;
    const horizontal = distance * Math.cos(pitch);
    const station = root.getWorldTransform();
    station.transformPoint(aim.set(x, y, z), aim);
    station.transformPoint(shotPosition.set(x + horizontal * Math.sin(yaw),
      y + distance * Math.sin(pitch), z + horizontal * Math.cos(yaw)), shotPosition);
    look.setLookAt(shotPosition, aim, pc.Vec3.UP);
    const width = canvas.clientWidth || canvas.width;
    const panelWidth = workbench.offsetWidth;
    return { position: shotPosition.clone(), rotation: shotRotation.setFromMat4(look).clone(), target: aim.clone(),
      fov: 38, nearClip: 0.024, farClip: 120, color: indoorColor.clone(), width: 1 - panelWidth / width };
  }

  function applyShot(shot) {
    camera.setPosition(shot.position);
    camera.setRotation(shot.rotation);
    camera.camera.fov = shot.fov;
    camera.camera.nearClip = shot.nearClip;
    camera.camera.farClip = shot.farClip;
    camera.camera.clearColor = shot.color;
    camera.camera.rect = new pc.Vec4(0, 0, shot.width, 1);
    currentTarget.copy(shot.target);
    requestRender();
  }

  const currentTarget = new pc.Vec3();
  function frameCamera() { applyShot(inspectionShot()); }

  function setFocus(id) {
    if (!Object.hasOwn(views, id)) return;
    if (active && focusMove && focus === id) return;
    focus = id;
    const view = views[id];
    const difference = view.yaw - (yaw ?? view.yaw);
    const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
    const target = new pc.Vec3(...view.target);
    if (!active || Math.max(Math.abs(turn), Math.abs(view.pitch - pitch),
      Math.abs(view.distance - distance), target.distance(focusTarget)) < 1e-5) {
      focusMove = null;
      ({ yaw, pitch, distance } = view);
      focusTarget.copy(target);
      frameCamera();
      return;
    }
    focusMove = { view, target, turn, yaw, pitch, distance, from: focusTarget.clone(), elapsed: 0,
      duration: reducedMotion.matches ? 0.44 : pc.math.clamp(0.56 + Math.abs(turn) * 0.32, 0.68, 1.28) };
  }

  function advanceCamera(dt) {
    if (!focusMove) return;
    const travel = focusMove;
    travel.elapsed = Math.min(travel.duration, travel.elapsed + dt);
    const t = travel.elapsed / travel.duration;
    if (t === 1) {
      ({ yaw, pitch, distance } = travel.view);
      focusTarget.copy(travel.target);
      focusMove = null;
    } else {
      const eased = t * t * t * (t * (6 * t - 15) + 10);
      const arc = 4 * eased * (1 - eased) * Math.min(Math.abs(travel.turn) / 1.15, 1);
      yaw = travel.yaw + travel.turn * eased;
      pitch = Math.min(1.42, pc.math.lerp(travel.pitch, travel.view.pitch, eased) + 0.12 * arc);
      distance = pc.math.lerp(travel.distance, travel.view.distance, eased) + 0.10 * arc;
      focusTarget.lerp(travel.from, travel.target, eased);
    }
    frameCamera();
  }

  function move(deltaYaw = 0, deltaPitch = 0, zoom = 0) {
    focusMove = null;
    yaw += deltaYaw;
    pitch = pc.math.clamp(pitch + deltaPitch, 0.06, 1.42);
    distance = pc.math.clamp(distance * Math.exp(zoom), 0.29, 2.12);
    frameCamera();
  }

  canvas.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    move((drag.x - event.clientX) * .009, (event.clientY - drag.y) * .009);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => { if (drag?.id === event.pointerId) drag = null; });
  }
  canvas.addEventListener('wheel', event => {
    if (!active || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    move(0, 0, event.deltaY * (event.deltaMode ? .024 : .0014));
  }, { passive: false });
  const resize = new ResizeObserver(() => { if (active) frameCamera(); });
  resize.observe(canvas);
  resize.observe(workbench);

  return {
    open({ x, y, z, heading, paving }) {
      root.setPosition(x, y, z);
      root.setEulerAngles(0, heading, 0);
      floor.place(x, z, heading, paving);
      root.enabled = true;
      setFocus('car');
    },
    setLift(baseHeight, visible, enclosure, finish, span) {
      const offset = baseHeight - root.getPosition().y;
      deck.enabled = visible;
      deck.setLocalPosition(0, offset, 0);
      floor.present(finish, span);
      room.enabled = enclosure > 0;
      room.setLocalPosition(0, offset - 2.6 * (1 - enclosure), 0);
      lamp.light.intensity = 0.76 * enclosure;
    },
    setReady(next) {
      active = next;
      slab.enabled = next;
      if (next) slab.rigidbody.teleport(slab.getPosition(), slab.getRotation());
      drag = null;
      remainingPress = remainingRecovery = 0;
      if (next) return;
      focusMove = null;
      bayOpen = false;
      vehicle.setBatteryBayOpen(false);
    },
    close() { root.enabled = false; },
    inspectionShot,
    applyShot,
    getShot() {
      const component = camera.camera;
      return { position: camera.getPosition().clone(), rotation: camera.getRotation().clone(),
        target: currentTarget.clone(), fov: component.fov, nearClip: component.nearClip,
        farClip: component.farClip, color: component.clearColor.clone(), width: component.rect.z };
    },
    project(point) {
      const screen = camera.camera.worldToScreen(new pc.Vec3(...point));
      return [screen.x, screen.y];
    },
    setFocus,
    advanceCamera,
    move,
    setBayOpen(next, inspect = true) {
      bayOpen = next;
      vehicle.setBatteryBayOpen?.(next);
      if (next && inspect) setFocus('battery');
    },
    press() {
      if (remainingPress > 0 || remainingRecovery > 0) return;
      remainingPress = pressDuration;
      remainingRecovery = recoveryDuration;
    },
    beforeTick(dt) {
      if (remainingPress > 1e-8) {
        vehicle.entity.rigidbody.applyForce(0, -pressForceNewtons, 0);
        remainingPress = Math.max(0, remainingPress - dt);
      } else if (remainingRecovery > 1e-8) remainingRecovery = Math.max(0, remainingRecovery - dt);
    },
    getState() {
      return { active, bayOpen, focus, yaw, pitch, distance,
        focusTransition: focusMove && { progress: focusMove.elapsed / focusMove.duration },
        floor: floor.getState(),
        referenceHeightM: vehicle.entity.getPosition().y - root.getPosition().y,
        phase: remainingPress > 1e-8 ? 'pressing' : remainingRecovery > 1e-8 ? 'recovering' : 'idle',
        pressForceNewtons: remainingPress > 1e-8 ? pressForceNewtons : 0 };
    }
  };
}
