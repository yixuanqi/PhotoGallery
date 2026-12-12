import { COURSE, FIELD, buildCourse } from './course.js';
import { OFFROAD_MAPS, createOffroadMaps } from './offroad-maps.js';
import { createPracticeTerrain } from './practice-terrain.js';
import { buildParkScenery } from './scenery.js';
import { createBrakeLane, createSlalomMarkers } from './training.js';
import { createSkillMarkers } from './skill-markers.js';
import { SKILLS } from './skill-layout.js';

const VIEW = {
  park: { yaw: 2.94, pitch: 0.93, distance: 26, target: [0, 0, 0.9] },
  sand: { yaw: -2.66, pitch: 0.77, distance: 21, target: [0, 0.28, 0.72] },
  mud: { yaw: -2.76, pitch: 0.81, distance: 21, target: [0, 0.23, 0.72] }
};
const CRAWL_VIEW = { yaw: -2.70, pitch: 0.77, distance: 9.4, target: [0.30, 0.21, 1] };

// Show the task at the same left/right orientation as its operator's camera.
const PARK_VIEWS = {
  route: [13, 0, 2.6], brake: [10.5, -1.8, 1], slalom: [15, .65, -.6],
  sandbox: [12, -2.6, 0], reverseBay: [7.4, -.4, 1],
  eight: [9.3, 0, 1], circle: [9, 0, 1]
};

function createParkPreview(pc, app, parent, requestDraw) {
  const root = new pc.Entity('公园训练场场地', app);
  parent.addChild(root);
  const renderOnly = { collisions: false };
  const field = buildCourse(pc, app, root, renderOnly);
  const practice = createPracticeTerrain(pc, app, root, renderOnly);
  const brake = createBrakeLane(pc, root);
  const slalom = createSlalomMarkers(pc, app, root, renderOnly);
  const marks = createSkillMarkers(pc, app, root);
  buildParkScenery(pc, app, { parent: root, ...FIELD }).then(requestDraw).catch(error => {
    console.warn('Map preview scenery could not be loaded', error);
  });

  // A preview-only heading key keeps the live field free of steering prompts.
  const arrow = new pc.Mesh(app.graphicsDevice);
  arrow.setPositions([0,0,.36, -.27,0,-.24, 0,0,-.11, .27,0,-.24]);
  arrow.setNormals([0,1,0, 0,1,0, 0,1,0, 0,1,0]);
  arrow.setIndices([0,1,2, 2,3,0]);
  arrow.update(pc.PRIMITIVE_TRIANGLES);
  const paint = new pc.StandardMaterial();
  paint.diffuse = new pc.Color().fromString('#ac3d1d');
  paint.cull = pc.CULLFACE_NONE;
  paint.update();
  function bearing(name, scale) {
    const entity = new pc.Entity(name, app);
    entity.addComponent('render', { meshInstances: [new pc.MeshInstance(arrow, paint)], castShadows: false });
    entity.setLocalScale(scale, 1, scale);
    root.addChild(entity);
    return entity;
  }
  const start = bearing('Preview starting heading', 1);
  const bends = [.08, .31, .58, .81].map(fraction => {
    const path = SKILLS.eight.path;
    const index = Math.floor((path.length - 1) * fraction);
    const [x, z] = path[index], [u, v] = path[index + 1];
    const turn = bearing('Figure eight preview direction', .52);
    turn.setPosition(x, .022, z);
    turn.setEulerAngles(0, Math.atan2(u - x, v - z) * 180 / Math.PI, 0);
    return turn;
  });
  return (id) => {
    root.enabled = Boolean(id);
    if (!id) return;
    field.setRouteActive(id === 'route');
    practice.setActive(id === 'sandbox');
    brake.setActive(id === 'brake');
    slalom.setActive(id === 'slalom');
    marks.setActive(SKILLS[id]?.map === 'park' ? id : null);
    const { x, z, yaw } = SKILLS[id]?.spawn ?? COURSE.spawn;
    start.setPosition(x, .025, z);
    start.setEulerAngles(0, yaw, 0);
    for (const turn of bends) turn.enabled = id === 'eight';
  };
}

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
  let course;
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
    const parkView = selected === 'park' && PARK_VIEWS[course];
    const view = parkView ? { yaw: Math.PI, pitch: 1.1, distance: parkView[0], target: [parkView[1],0,parkView[2]] }
      : route === 'crawl' ? CRAWL_VIEW : VIEW[selected];
    direction = view.yaw;
    pitch = view.pitch;
    distance = view.distance;
    target.set(...view.target);
    requestDraw();
  }

  function show(id, routeId = 'standard', courseId = 'route') {
    visible = true;
    if (id === selected && routeId === route && courseId === course) {
      requestDraw();
      return;
    }
    selected = id;
    route = routeId;
    course = courseId;
    canvas.dataset.map = id;
    canvas.dataset.route = route;
    canvas.dataset.course = course;
    delete canvas.dataset.ready;
    camera.camera.clearColor = new pc.Color(...(OFFROAD_MAPS[id]?.sky ?? [0.69, 0.77, 0.82]));
    offroad.setActive(id === 'park' ? null : id, route);

    if (id === 'park' && !park) park = createParkPreview(pc, app, terrainRoot, requestDraw);
    park?.(id === 'park' ? course : null);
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
