import { FIELD, buildCourse } from './course.js';
import { OFFROAD_MAPS, createOffroadMaps } from './offroad-maps.js';
import { createPracticeTerrain } from './practice-terrain.js';
import { buildParkScenery } from './scenery.js';

const VIEW = {
  park: { yaw: 2.94, pitch: 0.93, distance: 26, target: [0, 0, 0.9] },
  sand: { yaw: -2.66, pitch: 0.77, distance: 21, target: [0, 0.28, 0.72] },
  mud: { yaw: -2.76, pitch: 0.81, distance: 21, target: [0, 0.23, 0.72] }
};
const CRAWL_VIEW = { yaw: -2.70, pitch: 0.77, distance: 9.4, target: [0.30, 0.21, 1] };

export function createMapPreview(pc, canvas, resetButton) {
  const app = new pc.Application(canvas, {
    graphicsDeviceOptions: { antialias: true, alpha: false, powerPreference: 'low-power' }
  });
  // Render only on demand. This scene never runs gameplay updates or a second physics loop.
  app.autoRender = false;
  app.setCanvasFillMode(pc.FILLMODE_NONE);
  app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio, 1.5);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.scene.ambientLight = new pc.Color(0.62, 0.63, 0.67);

  const terrainRoot = new pc.Entity('Game map preview', app);
  app.root.addChild(terrainRoot);
  const offroad = createOffroadMaps(pc, app, terrainRoot, { collisions: false });
  const sun = new pc.Entity('Terrain preview daylight', app);
  sun.addComponent('light', { type: 'directional', color: new pc.Color(1, 0.94, 0.85), intensity: 1.64 });
  sun.setEulerAngles(-47, 22, -38);
  app.root.addChild(sun);
  const camera = new pc.Entity('Terrain preview orbit', app);
  camera.addComponent('camera', { fov: 40, nearClip: 0.7, farClip: 115 });
  app.root.addChild(camera);

  let park;
  let selected;
  let route;
  let visible = false;
  let frame;
  let direction;
  let pitch;
  let distance;
  let drag;
  const target = new pc.Vec3();

  function requestDraw() {
    if (!visible || frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      const { clientWidth, clientHeight } = canvas;
      if (!visible || !clientWidth || !clientHeight) return;
      const horizontal = distance * Math.cos(pitch);
      camera.camera.nearClip = Math.max(0.7, distance * 0.09);
      camera.setPosition(target.x + horizontal * Math.sin(direction), target.y + distance * Math.sin(pitch),
        target.z + horizontal * Math.cos(direction));
      camera.lookAt(target);
      app.resizeCanvas(clientWidth, clientHeight);
      app.render();
      canvas.dataset.ready = 'true';
    });
  }

  function resetView() {
    const view = route === 'crawl' ? CRAWL_VIEW : VIEW[selected];
    direction = view.yaw;
    pitch = view.pitch;
    distance = view.distance;
    target.set(...view.target);
    requestDraw();
  }

  function show(id, routeId = 'standard') {
    visible = true;
    if (id === selected && routeId === route) {
      requestDraw();
      return;
    }
    selected = id;
    route = routeId;
    canvas.dataset.map = id;
    canvas.dataset.route = route;
    delete canvas.dataset.ready;
    camera.camera.clearColor = new pc.Color(...(OFFROAD_MAPS[id]?.sky ?? [0.69, 0.77, 0.82]));
    offroad.setActive(id === 'park' ? null : id, route);

    if (id === 'park' && !park) {
      park = new pc.Entity('公园训练场场地', app);
      terrainRoot.addChild(park);
      buildCourse(pc, app, park, { collisions: false });
      createPracticeTerrain(pc, app, park, { collisions: false }).setActive(true);
      buildParkScenery(pc, app, { parent: park, ...FIELD }).then(requestDraw).catch(error => {
        console.warn('Map preview scenery could not be loaded', error);
      });
    }
    if (park) park.enabled = id === 'park';
    resetView();
  }

  function orbit(horizontal, vertical) {
    direction -= horizontal;
    pitch = pc.math.clamp(pitch + vertical, 0.23, 1.43);
    requestDraw();
  }

  function zoom(delta) {
    distance = pc.math.clamp(distance * Math.exp(delta), 7.3, 38);
    requestDraw();
  }

  function finishDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    canvas.classList.remove('map-preview-dragging');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!visible || drag || !event.isPrimary || event.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('map-preview-dragging');
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    orbit((event.clientX - drag.x) * 0.009, (event.clientY - drag.y) * 0.009);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => { if (event.pointerId === drag?.id) finishDrag(); });
  }
  canvas.addEventListener('wheel', event => {
    if (!visible || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
    zoom(event.deltaY * units * 0.0014);
  }, { passive: false });
  const keys = {
    ArrowLeft: () => orbit(-0.15, 0), ArrowRight: () => orbit(0.15, 0),
    ArrowUp: () => orbit(0, 0.13), ArrowDown: () => orbit(0, -0.13),
    Equal: () => zoom(-0.16), NumpadAdd: () => zoom(-0.16),
    Minus: () => zoom(0.16), NumpadSubtract: () => zoom(0.16)
  };
  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !keys[event.code]) return;
    event.preventDefault();
    keys[event.code]();
  });
  resetButton.addEventListener('click', resetView);
  new ResizeObserver(requestDraw).observe(canvas);

  return {
    show,
    hide() {
      visible = false;
      finishDrag();
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    }
  };
}
